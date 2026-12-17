'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeCanvas } = require('./fakepage.js');
const { Renderer, shade, hexToRgb } = require('../src/render.js');
const { Game, STATE } = require('../src/game.js');
const { COURSES } = require('../src/courses.js');
const { Autopilot } = require('../src/autopilot.js');

function drawSome(game, renderer, seconds, pilot) {
  for (let t = 0; t < seconds; t += 1 / 30) {
    game.update(1 / 30, pilot && game.state === STATE.PLAYING ? pilot.input(game.ball) : null);
    renderer.handleEvents(game, game.drainEvents());
    renderer.draw(game, 1 / 30, { touch: { active: true, sx: 10, sy: 10, kx: 30, ky: 20 } });
  }
}

COURSES.forEach((spec, n) => {
  test(`course${n + 1}_drawnWhilePlaying_drawsWithoutBadNumbers`, () => {
    const canvas = fakeCanvas();
    const r = new Renderer(canvas);
    r.resize(800, 600, 2);
    const g = new Game(COURSES);
    g.startGame(n);
    const pilot = new Autopilot(g.course);
    pilot.setHazards(g.hazards);
    drawSome(g, r, 6, pilot);
    assert.ok(canvas.ctx.calls.count > 1000);
    assert.deepEqual(canvas.ctx.calls.bad, []);
  });
});

test('everyEvent_handled_showsWordsWithoutThrowing', () => {
  const r = new Renderer(fakeCanvas());
  r.resize(640, 480, 1);
  const g = new Game(COURSES);
  g.startGame(0);
  const kinds = ['course', 'go', 'star', 'crunch', 'fell', 'respawned', 'fizz', 'crack', 'clear', 'finished', 'timeup', 'boing', 'bump', 'thud'];
  for (const type of kinds) r.handleEvents(g, [{ type, bonus: 100, id: 1 }]);
  assert.equal(r.flash.text, 'TIME UP');
  r.draw(g, 0.1, {});
});

test('ballFallingOffTheEdge_drawn_doesNotProduceBadNumbers', () => {
  const canvas = fakeCanvas();
  const r = new Renderer(canvas);
  r.resize(800, 600, 1);
  const g = new Game(COURSES);
  g.startGame(0);
  drawSome(g, r, 2.2, null);
  g.ball.x = -3;
  g.ball.y = -3;
  drawSome(g, r, 3, null);
  assert.deepEqual(canvas.ctx.calls.bad, []);
});

test('titleScreen_beforeAnyCourse_drawsJustTheSky', () => {
  const canvas = fakeCanvas();
  const r = new Renderer(canvas);
  r.resize(800, 600, 1);
  r.draw(new Game(COURSES), 0.016, { noHud: true });
  assert.ok(canvas.ctx.calls.count > 0);
});

test('colorHelpers_givenHexAndFactor_scaleAndClampTheColor', () => {
  assert.deepEqual(hexToRgb('#ff8000'), [255, 128, 0]);
  assert.equal(shade('#808080', 1), 'rgb(128,128,128)');
  assert.equal(shade('#808080', 0.5), 'rgb(64,64,64)');
  assert.equal(shade('#ffffff', 2), 'rgb(255,255,255)');
});
