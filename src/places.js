// Pure place/URL helpers: which realm & place a ?place= link opens, which built space
// a position is inside, and the URL to write back with history.replaceState.

export const REALM_SLUGS = ["hidden", "origin"];

export function parsePlace(search, spaces) {
  const q = new URLSearchParams(search);
  const raw = (q.get("place") || "").trim().toLowerCase();
  if (!raw && q.get("realm") === "hidden") return { realm: "hidden", place: "hidden" };
  if (REALM_SLUGS.includes(raw)) return { realm: raw, place: raw };
  const space = spaces.find((s) => s.slug === raw);
  if (!space) return { realm: "city", place: null };
  return { realm: "city", place: space.slug, built: space.status === "built" };
}

export function isInside(bounds, x, z, margin = 0) {
  return (
    x >= bounds.minX - margin &&
    x <= bounds.maxX + margin &&
    z >= bounds.minZ - margin &&
    z <= bounds.maxZ + margin
  );
}

export function placeAt(x, z, spaces) {
  for (const s of spaces) {
    if (s.status === "built" && s.bounds && isInside(s.bounds, x, z)) return s.slug;
  }
  return null;
}

export function placeUrl(href, place) {
  const url = new URL(href);
  url.searchParams.delete("realm");
  if (place) url.searchParams.set("place", place);
  else url.searchParams.delete("place");
  return `${url.pathname}${url.search}${url.hash}`;
}
