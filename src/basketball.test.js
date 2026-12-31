import test from "node:test";
import assert from "node:assert/strict";
import { createBasketballGame, SWEET_CHARGE, BALL_RADIUS } from "./world/basketball.js";
import { COURT } from "./world/cityLayout.js";
import { CONTEXT_PRIORITY, createPriorityChain } from "./world/keys.js";

test("walking into the ball picks it up; holding E charges and releasing shoots a made shot at sweet charge", () => {
  const game = createBasketballGame();
  const player = { x: COURT.center[0], y: 0, z: COURT.center[1], facing: Math.PI / 2 };

  game.step(0.016, player);
  assert.equal(game.held, true);

  assert.equal(game.startCharge(), true);
  while (game.charge < SWEET_CHARGE) game.step(0.02, player);
  assert.equal(game.releaseShot(player.x, player.y, player.z, player.facing), true);
  assert.equal(game.mode, "flight");

  for (let i = 0; i < 200; i++) game.step(0.016, { x: 25, y: 0, z: 65, facing: 0 });
  assert.equal(game.lastShotResult, "made", "sweet-spot charge should swish through the rim");
});

test("under-charged shot misses and out-of-bounds ball respawns at center court", () => {
  const game = createBasketballGame();
  const player = { x: COURT.center[0], y: 0, z: COURT.center[1], facing: Math.PI / 2 };
  game.step(0.016, player);
  assert.equal(game.held, true);

  game.startCharge();
  game.releaseShot(player.x, player.y, player.z, player.facing);
  for (let i = 0; i < 180; i++) game.step(0.016, { x: 22, y: 0, z: 60, facing: 0 });
  assert.equal(game.lastShotResult, "missed");

  game.ball.x = COURT.surface.maxX + 10;
  game.ball.z = COURT.surface.maxZ + 10;
  game.step(0.016, { x: 22, y: 0, z: 60, facing: 0 });
  assert.equal(game.ball.x, COURT.center[0]);
  assert.equal(game.ball.z, COURT.center[1]);
  assert.equal(game.ball.y, BALL_RADIUS);
});

test("E context priority puts basketball shoot above stage play mode", () => {
  const chain = createPriorityChain();
  const log = [];
  let holding = true;
  chain.register({ id: "play", priority: CONTEXT_PRIORITY.play, available: () => true, run: () => { log.push("play"); return true; } });
  chain.register({ id: "shoot", priority: CONTEXT_PRIORITY.shoot, available: () => holding, run: () => { log.push("shoot"); return true; } });
  assert.equal(chain.run(), true);
  assert.deepEqual(log, ["shoot"]);
  holding = false;
  assert.equal(chain.run(), true);
  assert.deepEqual(log, ["shoot", "play"]);
});

