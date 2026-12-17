'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Course = require('../src/course.js');
const { flatCourse, put } = require('./helpers.js');

const L = Course.LEVEL;

test('flatTile_heightAnywhere_isItsLevel', () => {
  const t = Course.makeTile(6);
  assert.equal(Course.tileHeight(t, 0, 0), 6 * L);
  assert.equal(Course.tileHeight(t, 0.7, 0.2), 6 * L);
});

test('rampDownEast_heightAcross_fallsOneLevelFromWestToEast', () => {
  const t = Course.makeTile(6, 'E', 1);
  assert.equal(Course.tileHeight(t, 0, 0.5), 6 * L);
  assert.equal(Course.tileHeight(t, 1, 0.5), 5 * L);
  assert.equal(Course.tileHeight(t, 0.5, 0.9), 5.5 * L);
});

test('rampsInEachDirection_heightAtTheirLowEdge_isOneLevelDown', () => {
  const cases = { E: [1, 0.5], W: [0, 0.5], S: [0.5, 1], N: [0.5, 0] };
  for (const dir of Object.keys(cases)) {
    const t = Course.makeTile(4, dir, 1);
    assert.equal(Course.tileHeight(t, cases[dir][0], cases[dir][1]), 3 * L, dir);
  }
});

test('steepRamp_heightAtLowEdge_isTwoLevelsDown', () => {
  const t = Course.makeTile(8, 'S', 2);
  assert.equal(Course.tileHeight(t, 0.5, 1), 6 * L);
});

test('ramps_gradient_pointsUphill', () => {
  assert.deepEqual(Course.tileGradient(Course.makeTile(5, 'E', 1)), { gx: -L, gy: 0 });
  assert.deepEqual(Course.tileGradient(Course.makeTile(5, 'N', 2)), { gx: 0, gy: 2 * L });
  assert.deepEqual(Course.tileGradient(Course.makeTile(5)), { gx: 0, gy: 0 });
  assert.deepEqual(Course.tileGradient(null), { gx: 0, gy: 0 });
});

test('emptySpace_groundAt_isMinusInfinity', () => {
  const c = flatCourse(3, 3, 10);
  assert.equal(c.groundAt(0.5, 0.5), -Infinity);
  assert.equal(c.groundAt(-5, 3), -Infinity);
  assert.equal(c.groundAt(3.5, 3.5), 10 * L);
});

test('waferTile_touchedLongEnough_breaksThenGrowsBack', () => {
  const c = flatCourse(3, 3, 10);
  const t = put(c, 3, 3, 10, { surface: 'wafer' });
  assert.equal(c.touchWafer(t, Course.WAFER_DELAY / 2), false);
  assert.equal(t.gone, false);
  assert.equal(c.touchWafer(t, Course.WAFER_DELAY / 2 + 0.01), true);
  assert.equal(t.gone, true);
  assert.equal(c.groundAt(3.5, 3.5), -Infinity);
  c.update(Course.WAFER_REGROW - 0.1);
  assert.equal(t.gone, true);
  c.update(0.2);
  assert.equal(t.gone, false);
  assert.equal(t.crumble, 0);
});

test('plainTile_touchWafer_neverBreaks', () => {
  const c = flatCourse(3, 3, 10);
  const t = c.tile(3, 3);
  assert.equal(c.touchWafer(t, 10), false);
  assert.equal(t.gone, false);
});

test('straightSpec_build_laysTilesOfTheRightWidthAndLength', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'E', segments: [{ len: 6, w: 3 }] });
  let count = 0;
  c.forEachTile(() => count++);
  assert.equal(count, 18);
  assert.equal(c.path.length, 6);
  assert.equal(c.groundAt(c.start.x, c.start.y), 10 * L);
});

test('rampSpec_build_heightFallsSmoothlyAlongThePath', () => {
  const c = Course.buildCourse({
    startHeight: 20, startDir: 'S',
    segments: [{ len: 2, w: 3 }, { len: 4, drop: 1 }, { len: 2 }, { len: 3, drop: 2 }, { len: 2 }],
  });
  // Walk down the center line in small steps: no sudden jumps.
  const p = c.path;
  let prev = c.groundAt(p[0].x, p[0].y);
  for (let y = p[0].y; y <= p[p.length - 1].y; y += 0.05) {
    const g = c.groundAt(p[0].x, y);
    assert.ok(Math.abs(g - prev) < 0.11, 'jump at y=' + y);
    prev = g;
  }
  assert.equal(c.groundAt(p[p.length - 1].x, p[p.length - 1].y), (20 - 4 - 6) * L);
});

test('ledgeSpec_build_leavesACliffOfThatManyLevels', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'E', segments: [{ len: 3, w: 3 }, { len: 3, ledge: 2 }] });
  const p = c.path;
  assert.equal(c.groundAt(p[2].x, p[2].y) - c.groundAt(p[3].x, p[3].y), 2 * L);
});

test('climbSpec_build_makesARampThatRises', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'E', segments: [{ len: 2, w: 3 }, { len: 2, drop: -1 }] });
  const p = c.path;
  assert.equal(c.groundAt(p[3].x + 0.499, p[3].y) > 11.99 * L, true);
  const t = c.tileAt(p[2].x, p[2].y);
  assert.equal(t.dir, 'W');
});

test('turnSpec_build_fillsTheCornerSoThePathStaysConnected', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'E', segments: [{ len: 4, w: 3 }, { dir: 'S', len: 4 }] });
  // Every step along the center line is on solid ground.
  for (let n = 1; n < c.path.length; n++) {
    const a = c.path[n - 1];
    const b = c.path[n];
    for (let f = 0; f <= 1; f += 0.1) {
      assert.ok(isFinite(c.groundAt(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)));
    }
  }
  // The outer corner is filled in too.
  const last = c.path[3];
  assert.ok(c.tileAt(last.x + 1, last.y - 1));
});

test('itemsInSpec_build_placesThemAlongAndBesideThePath', () => {
  const c = Course.buildCourse({
    startHeight: 10, startDir: 'E',
    segments: [{ len: 5, w: 5, items: [{ type: 'star', t: 2, lat: 1 }, { type: 'guard', t: 4, span: [-2, 2] }] }],
  });
  const star = c.items[0];
  assert.equal(star.x, c.path[2].x);
  assert.equal(star.y, c.path[2].y + 1); // to the right of travelling east is +y
  const guard = c.items[1];
  assert.equal(guard.ay, c.path[4].y - 2);
  assert.equal(guard.by, c.path[4].y + 2);
});

test('boostSpec_build_marksTheWayEachStripPushes', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'S', segments: [{ len: 3, w: 3, surface: 'boost' }] });
  c.forEachTile((t) => assert.equal(t.boostDir, 'S'));
});

test('badSpecs_build_throwClearErrors', () => {
  assert.throws(() => Course.buildCourse({ segments: [] }), /at least one segment/);
  assert.throws(() => Course.buildCourse({ segments: [{ dir: 'Q', len: 2 }] }), /Unknown direction/);
  assert.throws(() => Course.buildCourse({ segments: [{ len: 2, surface: 'jelly' }] }), /Unknown surface/);
});

test('builtCourse_bounds_leaveAMarginOfEmptySpace', () => {
  const c = Course.buildCourse({ startHeight: 10, startDir: 'W', segments: [{ len: 4, w: 3 }, { dir: 'N', len: 4 }] });
  for (let i = 0; i < c.width; i++) {
    assert.equal(c.tile(i, 0), null);
    assert.equal(c.tile(i, c.height - 1), null);
  }
  assert.ok(c.voidZ < c.minZ);
});
