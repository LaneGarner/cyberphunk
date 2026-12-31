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
    assert.equal(rides.promptAt(v.x + 1, v.z), `ride ${label}`);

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


test("Dude rides on top: e-bike saddle above the frame and both wheels, bars in front; scooter and board decks", async () => {
  const { RIDE_FIT, EBIKE_GEOMETRY: E, SCOOTER_GEOMETRY: S, RIDER_RADIUS, RIDER_HEIGHT } = await import("./world/vehicles.js");
  const { riderPose, rideMeshOrigin } = await import("./world/rides.js");
  // Dude's body: a sphere of RIDER_RADIUS resting on his base, plus the pill above it.
  const clearOfBody = (fit, y, z) => {
    const cy = fit.seatY + RIDER_RADIUS;
    return Math.hypot(y - cy, z - fit.seatZ) > RIDER_RADIUS + 0.02;
  };
  const eb = RIDE_FIT.ebike;
  const s = eb.scale;
  assert.ok(Math.abs(eb.seatY - (E.saddleY + E.saddleH / 2) * s) < 1e-9, "sits on the saddle top, not inside it");
  assert.ok(Math.abs(eb.seatZ - E.saddleZ * s) < 1e-9, "centred over the saddle");
  assert.ok(eb.seatY > (E.topTubeY + 0.05) * s, "above the frame");
  for (const wz of [-E.wheelZ, E.wheelZ]) {
    const outer = (E.wheelR + E.tubeR) * s;
    assert.ok((E.wheelY * s + outer) < eb.seatY, "wheel tops stay below Dude");
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      assert.ok(clearOfBody(eb, E.wheelY * s + Math.sin(a) * outer, wz * s + Math.cos(a) * outer), `wheel ${wz} fully clear of the body`);
    }
    assert.ok(Math.abs(E.wheelY - (E.wheelR + E.tubeR)) < 1e-9, "wheels rest on the ground");
  }
  assert.ok(E.barZ * s > eb.seatZ + RIDER_RADIUS + 0.1, "handlebars in front of Dude");
  assert.ok(E.barY * s > eb.seatY - 0.2 && E.barY * s < eb.seatY + RIDER_HEIGHT, "bars at hand height");
  assert.ok(clearOfBody(eb, E.barY * s, E.barZ * s));

  const sc = RIDE_FIT.scooter;
  assert.ok(Math.abs(sc.seatY - S.stripTop * sc.scale) < 1e-9, "stands on the scooter deck");
  assert.ok(Math.abs(sc.seatZ) + 0.2 < (S.deckLen / 2) * sc.scale, "feet on the deck");
  for (const wz of [-S.wheelZ, S.wheelZ]) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      assert.ok(clearOfBody(sc, (S.wheelY + Math.sin(a) * S.wheelR) * sc.scale, (wz + Math.cos(a) * S.wheelR) * sc.scale), "scooter wheels clear");
    }
  }
  for (let t = 0; t <= 1; t += 0.05) {
    const y = (S.stemBase[0] + (S.stemTop[0] - S.stemBase[0]) * t) * sc.scale;
    const z = (S.stemBase[1] + (S.stemTop[1] - S.stemBase[1]) * t) * sc.scale;
    assert.ok(clearOfBody(sc, y, z), "stem in front of Dude");
  }

  const pb = riderPose("paddleboard", RIDE_SPECS.paddleboard.deckY);
  assert.ok(pb.figureY > pb.meshY && Math.abs(pb.figureY - (RIDE_FIT.paddleboard.meshY + RIDE_FIT.paddleboard.seatY)) < 1e-9, "stands on the board");
  const bike = riderPose("ebike", 0.2);
  assert.ok(Math.abs(bike.meshY - 0.2) < 1e-9 && Math.abs(bike.figureY - (0.2 + eb.seatY)) < 1e-9, "the bike follows Dude's ground (and his hop)");

  // The ride mesh sits so its seat is under Dude whichever way he faces.
  for (const yaw of [0, 1, Math.PI, -2]) {
    const [mx, mz] = rideMeshOrigin("ebike", 5, 7, yaw);
    assert.ok(Math.abs(mx + Math.sin(yaw) * eb.seatZ - 5) < 1e-9 && Math.abs(mz + Math.cos(yaw) * eb.seatZ - 7) < 1e-9);
  }

  // Loop train: Dude rides inside the car (not on its roof), framed through clear glass.
  const { TRAIN_RIDER_Y, TRACK_Y, RIDING_CAR_OPACITY } = await import("./world/loopTrain.js");
  assert.ok(TRAIN_RIDER_Y > TRACK_Y && TRAIN_RIDER_Y + RIDER_HEIGHT < TRACK_Y + 1.4 + 1.35, "inside the car body");
  assert.ok(RIDING_CAR_OPACITY < 1);
});

test("bunny hop while riding: Space hops bike and Dude together, keeps momentum, no hold-to-fly", async () => {
  const { rideHop } = await import("./world/rides.js");
  const { createJump, stepJump, applyLandingGrip, HOLD_TO_FLY_TAPS } = await import("./world/motion.js");
  assert.equal(RIDE_SPECS.ebike.hopEnabled, true);
  assert.equal(RIDE_SPECS.scooter.hopEnabled, true);
  assert.equal(RIDE_SPECS.paddleboard.hopEnabled, false);

  for (const kind of ["ebike", "scooter"]) {
    const spec = RIDE_SPECS[kind];
    const jump = createJump();
    assert.equal(rideHop(jump, spec, 0, 20), true);
    assert.equal(jump.air, true);
    assert.equal(jump.carryZ, 20, "keeps forward momentum");
    // Mashing Space mid-air adds nothing; holding never cruise-flies.
    for (let i = 0; i < HOLD_TO_FLY_TAPS + 2; i++) assert.equal(rideHop(jump, spec, 0, 20), false);
    assert.equal(jump.boosts, 1);
    let y = 0;
    let peak = 0;
    let t = 0;
    let landed = false;
    for (let i = 0; i < 240 && !landed; i++) {
      const res = stepJump(jump, y, 0, 1 / 60, { holdJump: true });
      assert.equal(jump.holdFlying, false, "no hold-to-fly while riding");
      y = res.y;
      peak = Math.max(peak, y);
      t += 1 / 60;
      landed = res.landed;
    }
    assert.ok(landed, `${kind} lands`);
    assert.ok(peak > 0.45 && peak < 1.8, `${kind} short hop clears a curb (${peak})`);
    assert.ok(t < 1.4, `${kind} stays grounded-feeling (${t}s)`);
    assert.equal(jump.rideHop, false);
    const g = applyLandingGrip(0, 20, 1 / 60, { hasMoveInput: true, groundSpeed: spec.speeds[2] });
    assert.equal(g.vz, 20, "lands with grip at riding speed");
  }
  assert.equal(rideHop(createJump(), RIDE_SPECS.paddleboard), false, "no hop on the paddleboard");

  const fs = await import("node:fs");
  const rig = fs.readFileSync(new URL("./world/rig.js", import.meta.url), "utf8");
  assert.match(rig, /if \(!rideSpec\.waterOnly\) rideHop\(jump, rideSpec, state\.vx, state\.vz\)/);
  const rideCtl = createRideController();
  const bike = rideCtl.vehicles.find((v) => v.kind === "ebike");
  assert.equal(rideCtl.toggle(bike.x, bike.z).action, "mount");
  assert.equal(rideCtl.toggle(bike.x, bike.z).action, "dismount", "E still mounts and dismounts");
});
