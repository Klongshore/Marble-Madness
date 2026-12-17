'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Course = require('../src/course.js');
const Physics = require('../src/physics.js');
const { flatCourse, put, roll } = require('./helpers.js');

const L = Course.LEVEL;
const NONE = { ax: 0, ay: 0 };

function ballOn(course, x, y) {
  return Physics.createBall(x, y, course.groundAt(x, y));
}

test('flatGround_noPush_ballStaysStill', () => {
  const c = flatCourse(5, 5, 10);
  const b = ballOn(c, 4.5, 4.5);
  roll(Physics, b, c, NONE, 2);
  assert.equal(b.x, 4.5);
  assert.equal(b.y, 4.5);
  assert.equal(b.grounded, true);
});

test('flatGround_pushEast_ballRollsEast', () => {
  const c = flatCourse(9, 5, 10);
  const b = ballOn(c, 3, 4.5);
  roll(Physics, b, c, { ax: 1, ay: 0 }, 0.5);
  assert.ok(b.vx > 2, 'vx ' + b.vx);
  assert.ok(Math.abs(b.vy) < 1e-9);
  assert.ok(b.x > 3.5);
});

test('rampDownEast_noPush_ballPicksUpSpeedDownhill', () => {
  const c = flatCourse(9, 3, 10);
  for (let i = 2; i < 11; i++) for (let j = 2; j < 5; j++) put(c, i, j, 20 - (i - 2), { dir: 'E' });
  const b = ballOn(c, 3.5, 3.5);
  const z0 = b.z;
  roll(Physics, b, c, NONE, 0.6);
  assert.ok(b.vx > 2, 'vx ' + b.vx);
  assert.ok(b.z < z0, 'ball went down');
  assert.equal(b.grounded, true, 'stays on the ramp');
});

test('steeperRamp_noPush_ballSpeedsUpFaster', () => {
  const make = (steep) => {
    const c = flatCourse(9, 3, 10);
    for (let i = 2; i < 11; i++) for (let j = 2; j < 5; j++) put(c, i, j, 40 - (i - 2) * steep, { dir: 'E', steep: steep });
    const b = ballOn(c, 3.5, 3.5);
    roll(Physics, b, c, NONE, 0.4);
    return b.vx;
  };
  assert.ok(make(2) > make(1) * 1.15);
});

test('rollingBall_onTaffy_slowsMuchFasterThanOnFrost', () => {
  const speedAfter = (surface) => {
    const c = flatCourse(30, 3, 10, surface);
    const b = ballOn(c, 3, 3.5);
    b.vx = 6;
    roll(Physics, b, c, NONE, 0.5);
    return b.vx;
  };
  const frost = speedAfter('frost');
  const taffy = speedAfter('taffy');
  const mint = speedAfter('mint');
  assert.ok(taffy < frost * 0.3, 'taffy ' + taffy + ' frost ' + frost);
  assert.ok(mint > frost, 'mint ' + mint);
  assert.ok(mint > 5.7, 'mint barely slows');
});

test('ballOnBoostStrip_noPush_isPushedTheStripsWay', () => {
  const c = flatCourse(20, 3, 10, 'boost');
  c.forEachTile((t) => { t.boostDir = 'E'; });
  const b = ballOn(c, 3, 3.5);
  roll(Physics, b, c, NONE, 0.5);
  assert.ok(b.vx > 4, 'vx ' + b.vx);
});

test('fastBall_pushingHard_neverPassesTheSpeedCap', () => {
  const c = flatCourse(200, 3, 10, 'mint');
  const b = ballOn(c, 3, 3.5);
  roll(Physics, b, c, { ax: 1, ay: 0 }, 5);
  assert.ok(Physics.speedOf(b) <= Physics.P.MAX_SPEED + 1e-9);
});

test('ballRollingIntoAWall_move_bouncesBackAndDoesNotClimbIt', () => {
  const c = flatCourse(8, 3, 10);
  for (let j = 2; j < 5; j++) put(c, 7, j, 13); // a block 1.5 units taller
  const b = ballOn(c, 4.5, 3.5);
  b.vx = 5;
  const ev = roll(Physics, b, c, NONE, 0.6);
  assert.ok(b.x < 7, 'stayed before the wall, x=' + b.x);
  assert.ok(b.vx < 0, 'bounced back');
  assert.ok(ev.some((e) => e.type === 'bump'));
});

test('ballAtTheFootOfAGentleRamp_pushUphill_climbsIt', () => {
  const c = flatCourse(12, 3, 10);
  // Flat at level 10 for x 2..5, then ramps rising eastward.
  for (let i = 6; i < 14; i++) for (let j = 2; j < 5; j++) put(c, i, j, 11 + (i - 6), { dir: 'W' });
  const b = ballOn(c, 3.5, 3.5);
  roll(Physics, b, c, { ax: 1, ay: 0 }, 1.5);
  assert.ok(b.x > 7, 'got onto the ramp, x=' + b.x);
  assert.ok(b.z > 10 * L + 0.2);
});

test('ballAtTheFootOfASteepRamp_pushUphill_isNotStoppedByTheJoin', () => {
  const c = flatCourse(12, 3, 10);
  for (let i = 6; i < 14; i++) for (let j = 2; j < 5; j++) put(c, i, j, 12 + (i - 6) * 2, { dir: 'W', steep: 2 });
  const b = ballOn(c, 4.5, 3.5);
  b.vx = 6;
  roll(Physics, b, c, { ax: 1, ay: 0 }, 0.3);
  assert.ok(b.x > 6.1, 'went past the join, x=' + b.x);
});

test('ballRollingOffASmallLedge_move_fliesThenLandsSafely', () => {
  const c = flatCourse(12, 3, 10);
  for (let i = 7; i < 14; i++) for (let j = 2; j < 5; j++) put(c, i, j, 8);
  const b = ballOn(c, 5.5, 3.5);
  b.vx = 4;
  const ev = roll(Physics, b, c, NONE, 1);
  assert.ok(ev.some((e) => e.type === 'airborne'));
  assert.ok(!ev.some((e) => e.type === 'crunch'));
  assert.equal(b.grounded, true);
  assert.equal(b.z, 8 * L);
});

test('ballDroppingOffATallCliff_land_cracks', () => {
  const c = flatCourse(14, 3, 10);
  for (let i = 7; i < 16; i++) for (let j = 2; j < 5; j++) put(c, i, j, 2); // 4 units down
  const b = ballOn(c, 5.5, 3.5);
  b.vx = 3;
  const ev = roll(Physics, b, c, NONE, 1.5);
  const crunch = ev.find((e) => e.type === 'crunch');
  assert.ok(crunch, 'cracked');
  assert.ok(crunch.fall > Physics.P.CRUNCH_HEIGHT);
});

test('ballRollingOffTheEdge_fallForAWhile_isReportedFallen', () => {
  const c = flatCourse(5, 3, 10);
  const b = ballOn(c, 5.5, 3.5);
  b.vx = 3;
  const ev = roll(Physics, b, c, NONE, 2);
  assert.ok(ev.some((e) => e.type === 'fell'));
});

test('ballResting_onWafer_breaksItAndFallsThrough', () => {
  const c = flatCourse(5, 5, 10);
  put(c, 4, 4, 10, { surface: 'wafer' });
  const b = ballOn(c, 4.5, 4.5);
  const ev = roll(Physics, b, c, NONE, 2);
  assert.ok(ev.some((e) => e.type === 'crack'));
  assert.ok(ev.some((e) => e.type === 'fell'));
});

test('ballRollingQuickly_overWafer_getsAcrossBeforeItBreaks', () => {
  const c = flatCourse(12, 3, 10);
  for (let i = 5; i < 9; i++) for (let j = 2; j < 5; j++) put(c, i, j, 10, { surface: 'wafer' });
  const b = ballOn(c, 3, 3.5);
  b.vx = 4;
  const ev = roll(Physics, b, c, { ax: 1, ay: 0 }, 1.2);
  assert.ok(!ev.some((e) => e.type === 'fell'));
  assert.ok(b.x > 9);
});

test('ballOnGoal_step_reportsGoal', () => {
  const c = flatCourse(3, 3, 10, 'goal');
  const b = ballOn(c, 3.5, 3.5);
  const ev = [];
  Physics.stepBall(b, c, NONE, 1 / 120, ev);
  assert.ok(ev.some((e) => e.type === 'goal'));
});

test('launchedBall_inTheAir_risesThenComesBackDown', () => {
  const c = flatCourse(5, 5, 10);
  const b = ballOn(c, 4.5, 4.5);
  Physics.launch(b, 8);
  const ev = roll(Physics, b, c, NONE, 0.2);
  assert.ok(b.z > 10 * L + 0.5);
  roll(Physics, b, c, NONE, 1.5, ev);
  assert.equal(b.grounded, true);
  assert.ok(!ev.some((e) => e.type === 'crunch'), 'a vent launch alone never cracks Pip');
});

test('pushInTheAir_comparedWithOnGround_steersLess', () => {
  const c = flatCourse(9, 9, 10);
  const ground = ballOn(c, 6.5, 6.5);
  roll(Physics, ground, c, { ax: 1, ay: 0 }, 0.1);
  const air = ballOn(c, 6.5, 6.5);
  air.z += 5;
  air.grounded = false;
  roll(Physics, air, c, { ax: 1, ay: 0 }, 0.1);
  assert.ok(air.vx < ground.vx * 0.5);
});

test('middleOfAWideFloor_safeSpot_isTheTileCenter', () => {
  const c = flatCourse(5, 5, 10);
  assert.deepEqual(Physics.safeSpot(c, 4.2, 4.9), { x: 4.5, y: 4.5 });
});

test('edgeOfTheFloorOrOnWafer_safeSpot_isNone', () => {
  const c = flatCourse(5, 5, 10);
  assert.equal(Physics.safeSpot(c, 2.5, 4.5), null);
  put(c, 4, 4, 10, { surface: 'wafer' });
  assert.equal(Physics.safeSpot(c, 4.5, 4.5), null);
  assert.equal(Physics.safeSpot(c, 5.5, 4.5), null, 'next to wafer is not safe either');
});

test('place_aBallThatWasMoving_restsOnTheGroundThere', () => {
  const c = flatCourse(5, 5, 10);
  const b = ballOn(c, 3.5, 3.5);
  b.vx = 4; b.vz = -3; b.grounded = false; b.z = -20;
  Physics.place(b, c, 5.5, 5.5);
  assert.deepEqual([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.grounded], [5.5, 5.5, 10 * L, 0, 0, 0, true]);
});
