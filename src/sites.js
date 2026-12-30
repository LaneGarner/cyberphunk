// Pure placement math for spaces that are designed in their own coordinate frame and
// then dropped into a building somewhere in the city. A site moves the design `anchor`
// to the world point `at` and turns it by `turn` quarter turns, matching three.js
// `rotation.y = turn * PI / 2`. No three.js dependency so it can be unit tested.

function rotate(turn, x, z) {
  switch (((turn % 4) + 4) % 4) {
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      return [x, z];
  }
}

export function siteToWorld(site, x, z) {
  const [rx, rz] = rotate(site.turn, x - site.anchor[0], z - site.anchor[1]);
  return [site.at[0] + rx, site.at[1] + rz];
}

export function siteToLocal(site, x, z) {
  const [rx, rz] = rotate(-site.turn, x - site.at[0], z - site.at[1]);
  return [site.anchor[0] + rx, site.anchor[1] + rz];
}

/** Moves an axis-aligned box (any extra fields such as `height` are kept). */
export function siteBox(site, box) {
  const [ax, az] = siteToWorld(site, box.minX, box.minZ);
  const [bx, bz] = siteToWorld(site, box.maxX, box.maxZ);
  return { ...box, minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) };
}

export function siteYaw(site, yaw) {
  return yaw + (site.turn * Math.PI) / 2;
}
