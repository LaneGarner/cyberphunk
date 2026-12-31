import test from "node:test";
import assert from "node:assert/strict";
import { createRideController, RIDE_SPECS } from "./world/rides.js";
import { CHARGER_POSTS, CHARGER_POST_COLLIDERS } from "./world/vehicles.js";
import { resolveCircle } from "./world/collision.js";
import { spaces, playerConfig } from "./config.js";

test("scooter and e-bike are tucked far from start with Supercharger-style posts and expected top speeds", () => {
  const rides = createRideController();
  const scooter = rides.vehicles.find((v) => v.kind === "scooter");
  const ebike = rides.vehicles.find((v) => v.kind === "ebike");
  assert.ok(scooter && ebike);
  assert.ok(Math.hypot(scooter.x - playerConfig.start[0], scooter.z - playerConfig.start[1]) > 100, "scooter tucked far from start");
  assert.ok(Math.hypot(ebike.x - playerConfig.start[0], ebike.z - playerConfig.start[1]) > 100, "e-bike tucked far from start");
  assert.equal(RIDE_SPECS.scooter.speeds[2], 22);
  assert.equal(RIDE_SPECS.ebike.speeds[2], 42);
  assert.equal(CHARGER_POSTS.length, 2);
  assert.equal(CHARGER_POST_COLLIDERS.length, 2);

  const post = CHARGER_POSTS[0];
  const p = { x: post.x, y: 0, z: post.z };
  resolveCircle(p, playerConfig.radius, CHARGER_POST_COLLIDERS, playerConfig.stepHeight);
  assert.ok(Math.hypot(p.x - post.x, p.z - post.z) >= 0.35, "charger post pushes player out");
});

test("scooter and e-bike mount, ride, dismount, and auto-park outside indoor doorways", () => {
  const pizzeria = spaces.find((s) => s.slug === "pizzeria");
  const market = spaces.find((s) => s.slug === "farmers-market");

  for (const kind of ["scooter", "ebike"]) {
    const rides = createRideController();
    const v = rides.vehicles.find((x) => x.kind === kind);
    const label = RIDE_SPECS[kind].label;
    assert.equal(rides.promptAt(v.x + 1, v.z), `Ride ${label}`);

    const m = rides.toggle(v.x + 1, v.z, 0.5);
    assert.equal(m.action, "mount");
    assert.equal(m.kind, kind);
    assert.equal(rides.activeKind, kind);

    assert.equal(rides.parkAtDoorway(market), null);
    assert.equal(rides.activeKind, kind);

    const parked = rides.parkAtDoorway(pizzeria);
    assert.equal(parked.action, "parked");
    assert.deepEqual(parked.pos, pizzeria.entrance);
    assert.equal(rides.activeKind, null);

    rides.toggle(pizzeria.entrance[0], pizzeria.entrance[1], 0);
    assert.equal(rides.activeKind, kind);
    const dis = rides.toggle(pizzeria.entrance[0], pizzeria.entrance[1], 0);
    assert.equal(dis.action, "dismount");
    assert.equal(rides.activeKind, null);
  }
});

