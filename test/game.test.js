'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Game, STATE, RULES } = require('../src/game.js');
const Scores = require('../src/scores.js');

// Two tiny courses: a straight run east that ends in a goal.
function spec(name, time, extra) {
  return Object.assign({
    name: name, time: time, startHeight: 10, startDir: 'E',
    segments: [{ len: 6, w: 5 }, { len: 3, surface: 'goal' }],
  }, extra || {});
}
const EAST = { ax: 1, ay: 0 };

function run(game, seconds, push) {
  for (let t = 0; t < seconds; t += 1 / 60) game.update(1 / 60, push);
}

function runUntil(game, state, push, max) {
  for (let t = 0; t < (max || 30); t += 1 / 60) {
    game.update(1 / 60, push);
    if (game.state === state) return true;
  }
  return false;
}

test('newGame_start_waitsOnReadyThenPlays', () => {
  const g = new Game([spec('A', 30)]);
  assert.equal(g.state, STATE.TITLE);
  g.startGame();
  assert.equal(g.state, STATE.READY);
  assert.equal(g.timeLeft, 30);
  run(g, RULES.READY_TIME - 0.1, EAST);
  assert.equal(g.state, STATE.READY);
  assert.equal(g.timeLeft, 30, 'clock waits during ready');
  run(g, 0.2, EAST);
  assert.equal(g.state, STATE.PLAYING);
  assert.ok(g.drainEvents().some((e) => e.type === 'go'));
});

test('playing_timePasses_clockCountsDown', () => {
  const g = new Game([spec('A', 30)]);
  g.startGame();
  run(g, RULES.READY_TIME + 0.05, null);
  const before = g.timeLeft;
  run(g, 1, null);
  assert.ok(Math.abs(before - g.timeLeft - 1) < 0.05);
});

test('clockReachesZero_update_timesUpAndThenEnds', () => {
  const g = new Game([spec('A', 1)], new Scores.ScoreTable(Scores.memoryStorage()));
  g.startGame();
  assert.ok(runUntil(g, STATE.TIMEUP, null, 10));
  assert.equal(g.timeLeft, 0);
  assert.ok(runUntil(g, STATE.OVER, null, 10));
  const over = g.drainEvents().find((e) => e.type === 'over');
  assert.equal(over.qualifies, false);
});

test('ballReachesGoal_onFirstCourse_scoresBonusAndCarriesTimeOver', () => {
  const g = new Game([spec('A', 30), spec('B', 20)]);
  g.startGame();
  assert.ok(runUntil(g, STATE.CLEAR, EAST));
  const left = g.timeLeft;
  const expected = RULES.CLEAR_BONUS * 1 + Math.ceil(left) * RULES.SECOND_BONUS;
  assert.equal(g.score, expected);
  assert.ok(runUntil(g, STATE.READY, null));
  assert.equal(g.courseIndex, 1);
  assert.ok(Math.abs(g.timeLeft - (left + 20)) < 1e-9, 'left over time is added to the next course');
});

test('ballReachesGoal_onLastCourse_finishesWithBigBonus', () => {
  const g = new Game([spec('A', 30)], new Scores.ScoreTable(Scores.memoryStorage()));
  g.startGame();
  assert.ok(runUntil(g, STATE.FINISHED, EAST));
  assert.ok(g.score >= RULES.FINISH_BONUS);
  assert.ok(runUntil(g, STATE.OVER, null));
  const over = g.drainEvents().find((e) => e.type === 'over');
  assert.equal(over.qualifies, true);
});

test('goalTouchedTwice_update_bonusIsGivenOnce', () => {
  const g = new Game([spec('A', 30), spec('B', 20)]);
  g.startGame();
  assert.ok(runUntil(g, STATE.CLEAR, EAST));
  const s = g.score;
  run(g, 1, EAST);
  assert.equal(g.score, s);
});

test('ballRollsOffTheEdge_update_respawnsOnSafeGroundAndClockKeepsRunning', () => {
  const g = new Game([spec('A', 30)]);
  g.startGame();
  run(g, RULES.READY_TIME + 0.5, { ax: 0, ay: 0 });
  const safe = g.lastSafe;
  assert.ok(safe, 'has a safe spot');
  // Roll north, off the side of the path.
  assert.ok(runUntil(g, STATE.RESPAWN, { ax: 0, ay: -1 }));
  const t0 = g.timeLeft;
  assert.equal(g.respawnReason, 'fell');
  assert.ok(runUntil(g, STATE.PLAYING, null));
  assert.ok(g.timeLeft < t0 - RULES.FALL_DELAY + 0.1);
  assert.equal(g.ball.grounded, true);
  assert.ok(isFinite(g.course.groundAt(g.ball.x, g.ball.y)));
  assert.equal(g.falls, 1);
});

test('starOnThePath_ballRollsThrough_addsPointsAndSeconds', () => {
  const s = spec('A', 30, { segments: [{ len: 6, w: 5, items: [{ type: 'star', t: 3, lat: 0 }] }, { len: 3, surface: 'goal' }] });
  const g = new Game([s, spec('B', 10)]);
  g.startGame();
  run(g, RULES.READY_TIME + 0.02, null);
  const t0 = g.timeLeft;
  for (let t = 0; t < 10 && g.starsTaken === 0; t += 1 / 60) g.update(1 / 60, EAST);
  assert.equal(g.starsTaken, 1);
  assert.equal(g.score, 250);
  assert.ok(g.timeLeft > t0 - 3 + 2 - 0.01, 'got 2 seconds back');
});

test('paused_timePasses_nothingMoves', () => {
  const g = new Game([spec('A', 30)]);
  g.startGame();
  run(g, RULES.READY_TIME + 0.1, EAST);
  assert.equal(g.togglePause(), true);
  const snap = [g.timeLeft, g.ball.x];
  run(g, 2, EAST);
  assert.deepEqual([g.timeLeft, g.ball.x], snap);
  assert.equal(g.togglePause(), false);
  run(g, 0.2, EAST);
  assert.ok(g.ball.x > snap[1]);
});

test('titleScreen_togglePause_doesNothing', () => {
  const g = new Game([spec('A', 30)]);
  assert.equal(g.togglePause(), false);
  assert.equal(g.paused, false);
});

test('finishedGame_submitName_savesScoreAndGoesToTitle', () => {
  const table = new Scores.ScoreTable(Scores.memoryStorage());
  const g = new Game([spec('A', 30)], table);
  g.startGame();
  assert.ok(runUntil(g, STATE.OVER, EAST));
  const place = g.submitName('ace');
  assert.ok(place >= 0);
  assert.equal(g.state, STATE.TITLE);
  assert.equal(table.list()[place].name, 'ACE');
});

test('ballPosition_progress_growsFromStartToGoal', () => {
  const g = new Game([spec('A', 30), spec('B', 10)]);
  g.startGame();
  assert.equal(g.progress(), 0);
  runUntil(g, STATE.CLEAR, EAST);
  assert.ok(g.progress() > 0.7);
});

test('largeFrameGap_update_isCappedSoTheBallDoesNotJump', () => {
  const g = new Game([spec('A', 30)]);
  g.startGame();
  run(g, RULES.READY_TIME + 0.1, null);
  const t0 = g.timeLeft;
  g.update(5, EAST);
  assert.ok(t0 - g.timeLeft <= 0.11);
});

test('noCourses_constructGame_throws', () => {
  assert.throws(() => new Game([]), /No courses/);
});
