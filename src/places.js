// Pure place/URL helpers: which realm & place a ?place= link opens, which built space
// a position is inside, and the URL to write back with history.replaceState.

export const REALM_SLUGS = ["hidden", "origin"];
export const PLACE_REDIRECTS = { "noodle-alley": "pizzeria", "pawn-shop": "music-store", "river-walk": "the-boardwalk", "music-hall": "hall" };

/** Spaces that were removed: old links open the city start, old saved views are ignored. */
export const RETIRED_PLACES = ["laundromat-2am", "rain-soaked-plaza"];

/**
 * Which realm & place a ?place= link opens. `landmarks` (outdoor map places that are not
 * spaces, e.g. the basketball court) open the city at that landmark.
 */
export function parsePlace(search, spaces, landmarks = []) {
  const q = new URLSearchParams(search);
  const raw = (q.get("place") || "").trim().toLowerCase();
  if (!raw && q.get("realm") === "hidden") return { realm: "hidden", place: "hidden" };
  if (REALM_SLUGS.includes(raw)) return { realm: raw, place: raw };
  if (RETIRED_PLACES.includes(raw)) return { realm: "city", place: null };
  const target = PLACE_REDIRECTS[raw] ?? raw;
  const space = spaces.find((s) => s.slug === target);
  if (!space) {
    const mark = landmarks.find((l) => l.slug === target);
    return mark ? { realm: "city", place: null, landmark: mark.slug } : { realm: "city", place: null };
  }
  return { realm: "city", place: space.slug, built: space.status === "built" };
}

// Feet height check for stacked places (a roof over a room); no height means street level.
const inY = (b, y) => {
  const v = y ?? 0;
  return (b.minY == null || v >= b.minY) && (b.maxY == null || v <= b.maxY);
};

export function isInside(bounds, x, z, margin = 0) {
  return (
    x >= bounds.minX - margin &&
    x <= bounds.maxX + margin &&
    z >= bounds.minZ - margin &&
    z <= bounds.maxZ + margin
  );
}

/** The built space at (x, z); `y` (feet height, street level if omitted) tells stacked places apart. */
export function placeAt(x, z, spaces, y = null) {
  for (const s of spaces) {
    if (s.status === "built" && s.bounds && isInside(s.bounds, x, z) && inY(s.bounds, y)) return s.slug;
  }
  return null;
}

// Doorway hysteresis (world units, seconds): you enter a space once you are enterMargin
// inside its walls and leave once you are exitMargin outside them; after any change the
// place holds for `cooldown`. Walking slowly over a threshold can't flip back and forth.
export const DOORWAY = { enterMargin: 0.4, exitMargin: 0.9, cooldown: 0.35 };

/**
 * The one stable place state. update(x, z, now) returns true when the place changed;
 * sync(x, z, now) sets it outright (spawns, teleports, map jumps) and starts the
 * cooldown so the landing never bounces. `now` is in seconds.
 */
export function createPlaceTracker(spaces, { enterMargin, exitMargin, cooldown } = DOORWAY) {
  const built = spaces.filter((s) => s.status === "built" && s.bounds);
  let place = null;
  let changedAt = -Infinity;
  const enteredAt = (x, z, y) => built.find((s) => isInside(s.bounds, x, z, -enterMargin) && inY(s.bounds, y))?.slug ?? null;
  return {
    get place() {
      return place;
    },
    update(x, z, now, y = null) {
      if (now - changedAt < cooldown) return false;
      let next = place;
      if (place) {
        const current = built.find((s) => s.slug === place);
        if (!current || !isInside(current.bounds, x, z, exitMargin) || !inY(current.bounds, y)) next = enteredAt(x, z, y);
      } else {
        next = enteredAt(x, z, y);
      }
      if (next === place) return false;
      place = next;
      changedAt = now;
      return true;
    },
    sync(x, z, now, y = null) {
      place = placeAt(x, z, built, y);
      changedAt = now;
      return place;
    },
  };
}

export function placeUrl(href, place) {
  const url = new URL(href);
  url.searchParams.delete("realm");
  if (place) url.searchParams.set("place", place);
  else url.searchParams.delete("place");
  // Other parameters (e.g. ?time=21:30) are kept; colons stay readable.
  return `${url.pathname}${url.search.replace(/%3A/gi, ":")}${url.hash}`;
}

/**
 * Spaces whose place stops at their ceiling: flying out through the roof (or standing on
 * it) is outside, so the usual place-exit logic (music, map, hints) runs.
 */
export function capPlacesAtCeilings(spaces, ceilings) {
  return spaces.map((s) => {
    const c = ceilings?.[s.slug];
    if (c == null || !s.bounds) return s;
    const maxY = Math.min(s.bounds.maxY ?? Infinity, c - 0.05);
    return { ...s, bounds: { ...s.bounds, maxY } };
  });
}

/** Street spot just outside a space's entrance, facing out (away from the space). */
export function streetExitFor(space) {
  if (!space?.entrance) return null;
  const [x, z] = space.entrance;
  const [cx, cz] = space.spawn ?? space.center ?? space.entrance;
  const facing = x === cx && z === cz ? (space.facing ?? 0) + Math.PI : Math.atan2(x - cx, z - cz);
  return { x, z, facing };
}
