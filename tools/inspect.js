// Prints each course as text and lets the autopilot try it.
// node tools/inspect.js [courseNumber] [--map]
'use strict';
const { COURSES } = require('../src/courses.js');
const { Game, STATE } = require('../src/game.js');
const { Autopilot } = require('../src/autopilot.js');

function map(course) {
  const lines = [];
  for (let j = 0; j < course.height; j++) {
    let s = '';
    for (let i = 0; i < course.width; i++) {
      const t = course.tile(i, j);
      if (!t) { s += ' . '; continue; }
      const sym = { frost: ' ', taffy: 't', mint: 'm', wafer: 'w', boost: 'b', goal: 'G' }[t.surface];
      const d = t.dir ? { E: '>', W: '<', S: 'v', N: '^' }[t.dir] : sym;
      s += String(t.h).padStart(2, '0').slice(-2) + d;
    }
    lines.push(s);
  }
  return lines.join('\n');
}

function run(index, seconds) {
  const g = new Game(COURSES);
  g.startGame(index);
  g.timeLeft = 999;
  let pilot = new Autopilot(g.course);
  pilot.setHazards(g.hazards);
  const dt = 1 / 60;
  let t = 0;
  let falls = 0;
  const log = [];
  while (t < seconds) {
    const wasRespawn = g.state === STATE.RESPAWN;
    g.update(dt, g.state === STATE.PLAYING ? pilot.input(g.ball) : null);
    for (const e of g.drainEvents()) {
      if (e.type === 'fell' || e.type === 'crunch') { falls++; log.push(t.toFixed(1) + ' ' + e.type + ' at ' + g.ball.x.toFixed(1) + ',' + g.ball.y.toFixed(1)); }
      if (e.type === 'respawned') pilot.resync(g.ball);
    }
    if (g.state === STATE.CLEAR || g.state === STATE.FINISHED) return { done: true, time: 999 - g.timeLeft, falls, log };
    t += dt;
  }
  return { done: false, time: t, falls, log, at: [g.ball.x.toFixed(1), g.ball.y.toFixed(1)], progress: g.progress().toFixed(2) };
}

const only = process.argv[2] ? +process.argv[2] - 1 : null;
COURSES.forEach((spec, n) => {
  if (only != null && n !== only) return;
  const g = new Game(COURSES);
  g.startGame(n);
  if (process.argv.includes('--map')) console.log(map(g.course));
  const r = run(n, 120);
  console.log(n + 1, spec.name, JSON.stringify(r));
});
