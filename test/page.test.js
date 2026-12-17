'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPage } = require('./fakepage.js');

test('indexPage_loaded_showsTitleWithHighScoresAndRunsTheDemo', () => {
  const page = loadPage();
  assert.equal(page.scripts.length, 12);
  assert.equal(page.el('title').classList.contains('hidden'), false);
  assert.equal(page.el('scoreList').children.length, 5);
  const before = page.el('game').ctx.calls.count;
  page.frames(120);
  assert.ok(page.el('game').ctx.calls.count > before + 1000, 'the demo draws every frame');
  assert.deepEqual(page.el('game').ctx.calls.bad, []);
  assert.ok(page.win.sugarslope.game);
});

test('startButton_clicked_hidesTitleAndStartsCourseOne', () => {
  const page = loadPage();
  page.el('startBtn').fire('click');
  assert.equal(page.el('title').classList.contains('hidden'), true);
  page.frames(200);
  const g = page.win.sugarslope.game;
  assert.equal(g.courseIndex, 0);
  assert.equal(g.state, 'playing');
  assert.ok(g.timeLeft < g.course.time);
});

test('arrowKeyHeld_playing_movesPip', () => {
  const page = loadPage();
  page.key('Enter');
  page.frames(130);
  const g = page.win.sugarslope.game;
  const x0 = g.ball.x;
  const y0 = g.ball.y;
  page.key('ArrowRight');
  page.frames(40);
  page.key('ArrowRight', 'keyup');
  assert.ok(Math.hypot(g.ball.x - x0, g.ball.y - y0) > 0.3);
});

test('pKey_playing_pausesAndShowsPausePanelThenResumes', () => {
  const page = loadPage();
  page.key('Enter');
  page.frames(150);
  const g = page.win.sugarslope.game;
  page.key('KeyP');
  assert.equal(g.paused, true);
  assert.equal(page.el('pausePanel').classList.contains('hidden'), false);
  const t = g.timeLeft;
  page.frames(60);
  assert.equal(g.timeLeft, t, 'the clock stops while paused');
  page.key('KeyP');
  assert.equal(g.paused, false);
  assert.equal(page.el('pausePanel').classList.contains('hidden'), true);
});

test('mKey_anyTime_togglesMuteAndRemembersIt', () => {
  const page = loadPage();
  page.key('KeyM');
  assert.equal(page.win.sugarslope.sound.muted, true);
  assert.equal(page.el('muteBtn').classList.contains('off'), true);
  assert.equal(page.store.get('sugarslope.muted'), '1');
  page.key('KeyM');
  assert.equal(page.win.sugarslope.sound.muted, false);
});

test('pageHidden_playing_pausesByItself', () => {
  const page = loadPage();
  page.key('Enter');
  page.frames(10);
  page.doc.hidden = true;
  page.doc.fire('visibilitychange');
  assert.equal(page.win.sugarslope.game.paused, true);
});

test('clockRunsOut_highScore_asksForNameAndSavesIt', () => {
  const page = loadPage();
  page.key('Enter');
  const g = page.win.sugarslope.game;
  page.frames(130);
  g.score = 50000;
  g.timeLeft = 0.05;
  page.frames(400);
  assert.equal(page.el('namePanel').classList.contains('hidden'), false);
  page.el('nameInput').value = 'kev';
  page.el('nameForm').fire('submit');
  assert.equal(page.el('title').classList.contains('hidden'), false);
  const saved = JSON.parse(page.store.get('sugarslope.scores.v1'));
  assert.equal(saved[0].name, 'KEV');
  assert.equal(saved[0].score, 50000);
});

test('clockRunsOut_lowScore_showsGameOverAndEnterPlaysAgain', () => {
  const page = loadPage();
  page.key('Enter');
  const g = page.win.sugarslope.game;
  page.frames(130);
  g.score = 10;
  g.timeLeft = 0.05;
  page.frames(400);
  assert.equal(page.el('overPanel').classList.contains('hidden'), false);
  page.key('Enter');
  assert.equal(page.el('overPanel').classList.contains('hidden'), true);
  assert.equal(g.courseIndex, 0);
});

test('touchStick_dragged_movesPip', () => {
  const page = loadPage();
  page.key('Enter');
  page.frames(130);
  const g = page.win.sugarslope.game;
  const canvas = page.el('game');
  const x0 = g.ball.x;
  const y0 = g.ball.y;
  canvas.fire('touchstart', { changedTouches: [{ identifier: 1, clientX: 400, clientY: 300 }] });
  canvas.fire('touchmove', { changedTouches: [{ identifier: 1, clientX: 460, clientY: 300 }] });
  page.frames(40);
  canvas.fire('touchend', { changedTouches: [{ identifier: 1 }] });
  assert.ok(Math.hypot(g.ball.x - x0, g.ball.y - y0) > 0.3);
});
