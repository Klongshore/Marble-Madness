'use strict';
// Small courses for tests, built tile by tile.
const Course = require('../src/course.js');

/** A flat course of w x h tiles at the given height level, with a margin of empty space. */
function flatCourse(w, h, level, surface) {
  const c = new Course.Course(w + 4, h + 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) c.setTile(i + 2, j + 2, Course.makeTile(level || 10, null, 0, surface || 'frost'));
  }
  c.minZ = (level || 10) * Course.LEVEL;
  c.voidZ = c.minZ - 6;
  return c;
}

/** Sets one tile of a course. */
function put(course, i, j, level, opts) {
  const o = opts || {};
  const t = Course.makeTile(level, o.dir || null, o.steep || 1, o.surface || 'frost');
  if (o.boostDir) t.boostDir = o.boostDir;
  course.setTile(i, j, t);
  return t;
}

/** Runs the ball for a number of seconds with a fixed push. */
function roll(Physics, ball, course, push, seconds, events) {
  const ev = events || [];
  const dt = 1 / 120;
  for (let t = 0; t < seconds; t += dt) Physics.stepBall(ball, course, push, dt, ev);
  return ev;
}

module.exports = { flatCourse, put, roll };
