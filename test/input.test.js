'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Iso = require('../src/iso.js');
const Input = require('../src/input.js');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, msg + ': ' + a + ' vs ' + b);

test('groundPoint_project_movesRightAndDownTheScreen', () => {
  const o = Iso.project(0, 0, 0);
  const east = Iso.project(1, 0, 0);
  const south = Iso.project(0, 1, 0);
  const up = Iso.project(0, 0, 1);
  assert.ok(east.u > o.u && east.v > o.v, 'east is down-right');
  assert.ok(south.u < o.u && south.v > o.v, 'south is down-left');
  assert.ok(up.v < o.v && up.u === o.u, 'height goes straight up');
});

test('screenDirection_toWorldThenProject_pointsTheSameWayOnScreen', () => {
  for (const [u, v] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, -1], [-0.3, 0.8]]) {
    const w = Iso.screenDirToWorld(u, v);
    const p = Iso.project(w.x, w.y, 0);
    const len = Math.hypot(p.u, p.v);
    const want = Math.hypot(u, v);
    near(p.u / len, u / want, 'u for ' + u + ',' + v);
    near(p.v / len, v / want, 'v for ' + u + ',' + v);
    near(Math.hypot(w.x, w.y), 1, 'unit length');
  }
  assert.deepEqual(Iso.screenDirToWorld(0, 0), { x: 0, y: 0 });
});

test('upArrow_keysToScreenThenGround_pushesTowardTheTopOfTheScreen', () => {
  const s = Input.keysToScreen(new Set(['ArrowUp']));
  assert.deepEqual(s, { u: 0, v: -1 });
  const g = Input.screenToGround(s.u, s.v);
  assert.ok(g.ax < 0 && g.ay < 0, 'north-west on the ground');
  near(g.ax, g.ay, 'straight up the screen');
});

test('twoKeysTogether_keysToScreen_stayFullStrengthNotMore', () => {
  const s = Input.keysToScreen(new Set(['KeyD', 'KeyS']));
  near(Math.hypot(s.u, s.v), 1, 'length');
  assert.deepEqual(Input.keysToScreen(new Set(['ArrowLeft', 'ArrowRight'])), { u: 0, v: 0 });
});

test('mouseFlicks_mouseToScreen_scaleWithSpeedUpToALimit', () => {
  const slow = Input.mouseToScreen(5, 0, 1 / 60);
  const fast = Input.mouseToScreen(200, 0, 1 / 60);
  assert.ok(slow.u > 0 && slow.u < 1);
  near(fast.u, Input.MOUSE_MAX, 'capped');
  assert.deepEqual(Input.mouseToScreen(0, 0, 1 / 60), { u: 0, v: 0 });
  assert.deepEqual(Input.mouseToScreen(5, 5, 0), { u: 0, v: 0 });
});

test('smallStickWobble_stickToScreen_isIgnored', () => {
  assert.deepEqual(Input.stickToScreen(0.1, -0.1), { u: 0, v: 0 });
  const full = Input.stickToScreen(1, 0);
  near(full.u, 1, 'full tilt');
});

test('bigPush_screenToGround_isCappedAtTheGivenLength', () => {
  const g = Input.screenToGround(10, 0, 1.4);
  near(Math.hypot(g.ax, g.ay), 1.4, 'capped');
  assert.deepEqual(Input.screenToGround(0, 0), { ax: 0, ay: 0 });
});

test('inputWithNoPage_readWithHeldKeys_givesThePush', () => {
  const inp = new Input.Input(null);
  inp.keys.add('ArrowRight');
  const g = inp.read(1 / 60);
  assert.ok(g.ax > 0 && g.ay < 0, 'up-right on the ground is screen right');
  inp.clear();
  assert.deepEqual(inp.read(1 / 60), { ax: 0, ay: 0 });
});

test('inputWithMouseTravel_read_pushesThatWayThenFades', () => {
  const inp = new Input.Input(null);
  inp.mouseU = 20;
  const first = inp.read(1 / 60);
  assert.ok(first.ax > 0);
  let later = first;
  for (let k = 0; k < 30; k++) later = inp.read(1 / 60);
  assert.ok(Math.hypot(later.ax, later.ay) < 0.01);
});
