'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Course = require('../src/course.js');
const Physics = require('../src/physics.js');
const Hazards = require('../src/hazards.js');
const { COURSES } = require('../src/courses.js');
const { Game, STATE } = require('../src/game.js');
const { Autopilot } = require('../src/autopilot.js');

/** Lets the computer player try one course; returns seconds taken or null. */
function autoplay(index, options, limit) {
  const g = new Game(COURSES);
  g.startGame(index);
  g.timeLeft = 999;
  const pilot = new Autopilot(g.course, options);
  pilot.setHazards(g.hazards);
  for (let t = 0; t < (limit || 120); t += 1 / 60) {
    g.update(1 / 60, g.state === STATE.PLAYING ? pilot.input(g.ball) : null);
    for (const e of g.drainEvents()) if (e.type === 'respawned') pilot.resync(g.ball);
    if (g.state === STATE.CLEAR || g.state === STATE.FINISHED) return { seconds: 999 - g.timeLeft, falls: g.falls };
  }
  return null;
}

test('allCourses_count_isSixWithUniqueNames', () => {
  assert.equal(COURSES.length, 6);
  assert.equal(new Set(COURSES.map((c) => c.name)).size, 6);
});

for (const [n, spec] of COURSES.entries()) {
  const label = 'course' + (n + 1);

  test(label + '_build_hasAGoalAndStartsOnSolidGround', () => {
    const c = Course.buildCourse(spec);
    let goals = 0;
    c.forEachTile((t) => { if (t.surface === 'goal') goals++; });
    assert.ok(goals >= 3);
    assert.ok(isFinite(c.groundAt(c.start.x, c.start.y)));
    assert.ok(Physics.safeSpot(c, c.start.x, c.start.y), 'start is away from edges');
    assert.ok(spec.time > 0 && spec.palette && spec.subtitle);
  });

  test(label + '_centerLine_isSolidWithNoWallsAndNoDropTallEnoughToCrack', () => {
    const c = Course.buildCourse(spec);
    for (let k = 1; k < c.path.length; k++) {
      const a = c.path[k - 1];
      const b = c.path[k];
      let prev = c.groundAt(a.x, a.y);
      for (let f = 0.05; f <= 1.0001; f += 0.05) {
        const g = c.groundAt(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
        assert.ok(isFinite(g), 'hole on the center line near step ' + k);
        assert.ok(g - prev <= Physics.P.STEP, 'wall on the center line near step ' + k);
        assert.ok(prev - g < Physics.P.CRUNCH_HEIGHT - 0.8, 'drop too tall near step ' + k);
        prev = g;
      }
    }
  });

  test(label + '_items_sitOnSolidGround', () => {
    const c = Course.buildCourse(spec);
    for (const it of c.items) {
      assert.ok(isFinite(c.groundAt(it.x, it.y)), it.type + ' ' + it.id + ' is over empty space');
      if (it.type === 'guard') {
        assert.ok(isFinite(c.groundAt(it.ax, it.ay)) && isFinite(c.groundAt(it.bx, it.by)), 'guard path ends on ground');
      }
    }
  });

  test(label + '_vents_neverThrowPipHighEnoughToCrack', () => {
    const c = Course.buildCourse(spec);
    const list = Hazards.createHazards(c);
    for (const v of list.filter((h) => h.type === 'vent')) {
      const rise = (v.power * v.power) / (2 * Physics.P.GRAVITY);
      for (let dx = -3; dx <= 3; dx += 0.25) {
        for (let dy = -3; dy <= 3; dy += 0.25) {
          const g = c.groundAt(v.x + dx, v.y + dy);
          if (!isFinite(g)) continue;
          assert.ok(v.z - g + rise < Physics.P.CRUNCH_HEIGHT, 'vent ' + v.id + ' too close to a drop');
        }
      }
    }
  });

  test(label + '_computerPlayer_finishesWellInsideTheTimeLimit', () => {
    const r = autoplay(n);
    assert.ok(r, 'reached the goal');
    assert.ok(r.seconds < spec.time * 0.65, r.seconds.toFixed(1) + 's of ' + spec.time);
  });

  test(label + '_carefulComputerPlayer_stillFinishesInTime', () => {
    const r = autoplay(n, { cruise: 2.4, narrowCruise: 1.8 });
    assert.ok(r, 'reached the goal');
    assert.ok(r.seconds < spec.time, r.seconds.toFixed(1) + 's of ' + spec.time);
  });
}

test('laterCourses_hazards_getBusierThanThePracticeRun', () => {
  const count = (spec) => Course.buildCourse(spec).items.filter((i) => i.type !== 'star').length;
  assert.ok(count(COURSES[5]) > count(COURSES[0]) * 3);
  const surfaces = (spec) => new Set(spec.segments.map((s) => s.surface || 'frost')).size;
  assert.ok(surfaces(COURSES[5]) > surfaces(COURSES[0]));
});

test('wholeGame_computerPlayerWithTimeCarriedOver_reachesTheEndWithAScore', () => {
  const g = new Game(COURSES);
  g.startGame();
  let pilot = null;
  let finished = false;
  for (let t = 0; t < 400 && !finished; t += 1 / 60) {
    if (!pilot || pilot.course !== g.course) { pilot = new Autopilot(g.course); pilot.setHazards(g.hazards); }
    g.update(1 / 60, g.state === STATE.PLAYING ? pilot.input(g.ball) : null);
    for (const e of g.drainEvents()) {
      if (e.type === 'respawned') pilot.resync(g.ball);
      if (e.type === 'finished') finished = true;
      if (e.type === 'timeup') assert.fail('ran out of time on course ' + (g.courseIndex + 1));
    }
  }
  assert.ok(finished);
  assert.ok(g.score > 20000, 'score ' + g.score);
});
