'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Physics = require('../src/physics.js');
const Hazards = require('../src/hazards.js');
const { flatCourse } = require('./helpers.js');

function setup(items) {
  const c = flatCourse(12, 12, 10);
  c.items = items.map((it, n) => Object.assign({ id: n }, it));
  const list = Hazards.createHazards(c);
  return { c, list };
}

function ballAt(c, x, y) {
  return Physics.createBall(x, y, c.groundAt(x, y));
}

test('unknownItemType_create_throws', () => {
  assert.throws(() => setup([{ type: 'dragon', x: 5, y: 5 }]), /Unknown course item/);
});

test('star_ballRollsOverIt_isTakenOnce', () => {
  const { c, list } = setup([{ type: 'star', x: 6.5, y: 6.5 }]);
  const b = ballAt(c, 6.4, 6.5);
  const ev = [];
  Hazards.collide(list, b, c, ev);
  Hazards.collide(list, b, c, ev);
  assert.equal(ev.filter((e) => e.type === 'star').length, 1);
  assert.equal(list[0].taken, true);
});

test('star_ballFarAway_staysPut', () => {
  const { c, list } = setup([{ type: 'star', x: 6.5, y: 6.5 }]);
  const ev = [];
  Hazards.collide(list, ballAt(c, 3.5, 3.5), c, ev);
  assert.equal(ev.length, 0);
  assert.equal(list[0].taken, false);
});

test('guard_overTime_pacesBetweenItsEndsAndTurnsBack', () => {
  const { c, list } = setup([{ type: 'guard', x: 6, y: 5, ax: 6, ay: 4, bx: 6, by: 8, speed: 2 }]);
  const g = list[0];
  let minY = Infinity, maxY = -Infinity;
  for (let t = 0; t < 6; t += 1 / 60) {
    Hazards.updateHazards(list, c, 1 / 60);
    minY = Math.min(minY, g.y);
    maxY = Math.max(maxY, g.y);
  }
  assert.ok(minY >= 4 - 1e-9 && maxY <= 8 + 1e-9);
  assert.ok(maxY - minY > 3.9, 'covers the whole line');
  assert.equal(g.x, 6);
});

test('guard_ballRunsIntoIt_ballIsPushedAwayAndBounced', () => {
  const { c, list } = setup([{ type: 'guard', x: 7, y: 6.5, ax: 7, ay: 6.5, bx: 7, by: 6.5 }]);
  const b = ballAt(c, 6.5, 6.5);
  b.vx = 3;
  const ev = [];
  Hazards.collide(list, b, c, ev);
  assert.ok(b.vx < 0, 'sent back west');
  assert.ok(7 - b.x >= Physics.P.RADIUS + Hazards.H.GUARD_RADIUS - 1e-6, 'no longer overlapping');
  assert.ok(ev.some((e) => e.type === 'boing'));
});

test('guard_ballFarBelowIt_doesNotTouch', () => {
  const { c, list } = setup([{ type: 'guard', x: 7, y: 6.5, ax: 7, ay: 6.5, bx: 7, by: 6.5 }]);
  const b = ballAt(c, 6.8, 6.5);
  b.z -= 3;
  const ev = [];
  Hazards.collide(list, b, c, ev);
  assert.equal(ev.length, 0);
});

test('bumper_ballTouchesIt_comesOffFasterThanItWent', () => {
  const { c, list } = setup([{ type: 'bumper', x: 7, y: 6.5 }]);
  const b = ballAt(c, 6.3, 6.5);
  b.vx = 2;
  Hazards.collide(list, b, c, []);
  assert.ok(b.vx < -2, 'vx ' + b.vx);
});

test('sweeper_overTime_armsTurnAtItsSpin', () => {
  const { c, list } = setup([{ type: 'sweeper', x: 6.5, y: 6.5, arm: 2, spin: 1.5, arms: 2 }]);
  Hazards.updateHazards(list, c, 1);
  assert.ok(Math.abs(list[0].angle - 1.5) < 1e-9);
  const ends = Hazards.armEnds(list[0]);
  assert.equal(ends.length, 2);
  assert.ok(Math.abs(Math.hypot(ends[0].x - 6.5, ends[0].y - 6.5) - 2) < 1e-9);
});

test('sweeper_armSwingsIntoTheBall_knocksItAlong', () => {
  // Arm along +x, turning toward +y; ball sits just ahead of it.
  const { c, list } = setup([{ type: 'sweeper', x: 5.5, y: 5.5, arm: 2, spin: 2, arms: 1, angle: 0 }]);
  const b = ballAt(c, 6.8, 5.5 + 0.3);
  const ev = [];
  Hazards.collide(list, b, c, ev);
  assert.ok(b.vy > 1, 'pushed the way the arm turns, vy ' + b.vy);
  assert.ok(ev.some((e) => e.type === 'whack'));
});

test('vent_duringItsBurst_throwsAGroundedBallUp', () => {
  const { c, list } = setup([{ type: 'vent', x: 6.5, y: 6.5, phase: 0 }]);
  assert.equal(Hazards.ventActive(list[0]), true);
  const b = ballAt(c, 6.5, 6.5);
  const ev = [];
  Hazards.collide(list, b, c, ev);
  assert.equal(b.grounded, false);
  assert.equal(b.vz, Hazards.H.VENT_POWER);
  assert.ok(ev.some((e) => e.type === 'fizz'));
});

test('vent_betweenBursts_leavesTheBallAlone', () => {
  const { c, list } = setup([{ type: 'vent', x: 6.5, y: 6.5, phase: 1 }]);
  assert.equal(Hazards.ventActive(list[0]), false);
  const b = ballAt(c, 6.5, 6.5);
  Hazards.collide(list, b, c, []);
  assert.equal(b.grounded, true);
});

test('vent_overOnePeriod_isOnForItsBurstShare', () => {
  const { c, list } = setup([{ type: 'vent', x: 6.5, y: 6.5, period: 2, burst: 0.5 }]);
  let on = 0;
  const steps = 2000;
  for (let k = 0; k < steps; k++) {
    if (Hazards.ventActive(list[0])) on++;
    Hazards.updateHazards(list, c, 2 / steps);
  }
  assert.ok(Math.abs(on / steps - 0.25) < 0.01);
});

test('hazardPushingBallIntoAWall_collide_leavesTheBallOutOfTheWall', () => {
  const { c, list } = setup([{ type: 'bumper', x: 3.2, y: 6.5 }]);
  // Make a tall wall just east of the ball.
  const Course = require('../src/course.js');
  for (let j = 2; j < 14; j++) c.setTile(5, j, Course.makeTile(20));
  const b = ballAt(c, 4.6, 6.5);
  Hazards.collide(list, b, c, []);
  assert.ok(b.x < 5, 'x ' + b.x);
});
