/*
 * Sugarslope - how the gumball rolls.
 * Plain functions on plain objects, so tests can drive them directly.
 */
(function (root, factory) {
  const Course = typeof require === 'function' ? require('./course.js') : root.Sugarslope.Course;
  const mod = factory(Course);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Physics = mod;
})(typeof self !== 'undefined' ? self : this, function (Course) {
  'use strict';

  const P = {
    RADIUS: 0.3,
    GRAVITY: 24, // world units per second squared
    ROLL_FACTOR: 5 / 7, // a rolling ball picks up speed a little slower than a sliding one
    CONTROL: 13, // push from the player at full input
    AIR_CONTROL: 0.25, // share of that push while in the air
    AIR_DRAG: 0.1,
    MAX_SPEED: 10,
    BOOST_MAX_SPEED: 12,
    STEP: 0.35, // a rise taller than this is a wall
    STICK: 0.04, // how far the ground may drop away before the ball takes off
    WALL_BOUNCE: 0.45,
    CRUNCH_HEIGHT: 2.6, // a fall taller than this cracks the gumball
    THUD_SPEED: 5,
    BOOST: 22,
    FRICTION: { frost: 0.55, taffy: 4.5, mint: 0.06, wafer: 0.55, boost: 0.5, goal: 2.5 },
  };

  function createBall(x, y, z) {
    return {
      x: x, y: y, z: z,
      vx: 0, vy: 0, vz: 0,
      grounded: true,
      peakZ: z,
      rollX: 0, rollY: 0, // distance rolled, for drawing the spin
    };
  }

  function place(ball, course, x, y) {
    ball.x = x;
    ball.y = y;
    ball.z = course.groundAt(x, y);
    ball.vx = ball.vy = ball.vz = 0;
    ball.grounded = true;
    ball.peakZ = ball.z;
  }

  function speedOf(ball) {
    return Math.hypot(ball.vx, ball.vy);
  }

  function isWall(course, ball, px, py, expected) {
    const g = course.groundAt(px, py);
    return g > Math.max(ball.z, expected) + P.STEP;
  }

  /**
   * Advances the ball by dt seconds.
   * input: { ax, ay } push on the ground plane, length up to about 1.
   * events: an array that collects what happened ({ type, ... }).
   */
  function stepBall(ball, course, input, dt, events) {
    const ax = input ? input.ax || 0 : 0;
    const ay = input ? input.ay || 0 : 0;
    const tile = ball.grounded ? course.tileAt(ball.x, ball.y) : null;
    const grad = ball.grounded ? Course.tileGradient(tile) : { gx: 0, gy: 0 };
    let maxSpeed = P.MAX_SPEED;

    if (ball.grounded) {
      const g2 = grad.gx * grad.gx + grad.gy * grad.gy;
      const slope = (P.GRAVITY * P.ROLL_FACTOR) / (1 + g2);
      ball.vx += (-grad.gx * slope + ax * P.CONTROL) * dt;
      ball.vy += (-grad.gy * slope + ay * P.CONTROL) * dt;
      const surface = tile ? tile.surface : 'frost';
      const k = P.FRICTION[surface] != null ? P.FRICTION[surface] : P.FRICTION.frost;
      const damp = Math.exp(-k * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      if (tile && surface === 'boost' && tile.boostDir) {
        const d = Course.DIRS[tile.boostDir];
        ball.vx += d[0] * P.BOOST * dt;
        ball.vy += d[1] * P.BOOST * dt;
        maxSpeed = P.BOOST_MAX_SPEED;
      }
    } else {
      ball.vx += ax * P.CONTROL * P.AIR_CONTROL * dt;
      ball.vy += ay * P.CONTROL * P.AIR_CONTROL * dt;
      const damp = Math.exp(-P.AIR_DRAG * dt);
      ball.vx *= damp;
      ball.vy *= damp;
    }

    const sp = speedOf(ball);
    if (sp > maxSpeed) {
      ball.vx *= maxSpeed / sp;
      ball.vy *= maxSpeed / sp;
    }

    // How fast the ground under the ball rises or falls as it rolls.
    const vzAlong = grad.gx * ball.vx + grad.gy * ball.vy;

    // Move across the ground one axis at a time, bouncing off walls.
    const startX = ball.x;
    const startY = ball.y;
    if (ball.vx !== 0) {
      const nx = ball.x + ball.vx * dt;
      const px = nx + Math.sign(ball.vx) * P.RADIUS;
      const expected = ball.grounded ? ball.z + grad.gx * (px - ball.x) : ball.z;
      if (isWall(course, ball, px, ball.y, expected)) {
        if (Math.abs(ball.vx) > 1.5) events.push({ type: 'bump', strength: Math.abs(ball.vx) });
        ball.vx = -ball.vx * P.WALL_BOUNCE;
      } else {
        ball.x = nx;
      }
    }
    if (ball.vy !== 0) {
      const ny = ball.y + ball.vy * dt;
      const py = ny + Math.sign(ball.vy) * P.RADIUS;
      const expected = ball.grounded ? ball.z + grad.gy * (py - ball.y) : ball.z;
      if (isWall(course, ball, ball.x, py, expected)) {
        if (Math.abs(ball.vy) > 1.5) events.push({ type: 'bump', strength: Math.abs(ball.vy) });
        ball.vy = -ball.vy * P.WALL_BOUNCE;
      } else {
        ball.y = ny;
      }
    }
    ball.rollX += ball.x - startX;
    ball.rollY += ball.y - startY;

    // Up and down.
    const ground = course.groundAt(ball.x, ball.y);
    if (ball.grounded) {
      const tol = P.STICK + speedOf(ball) * dt * 1.1;
      if (ground >= ball.z - tol) {
        ball.z = ground;
        ball.vz = 0;
      } else {
        ball.grounded = false;
        ball.vz = Math.min(0, vzAlong);
        ball.peakZ = ball.z;
        events.push({ type: 'airborne' });
      }
    } else {
      ball.vz -= P.GRAVITY * dt;
      ball.z += ball.vz * dt;
      if (ball.z > ball.peakZ) ball.peakZ = ball.z;
      if (ground > -Infinity && ball.z <= ground) {
        const fall = ball.peakZ - ground;
        const impact = -ball.vz;
        ball.z = ground;
        ball.vz = 0;
        ball.grounded = true;
        ball.peakZ = ground;
        if (fall > P.CRUNCH_HEIGHT) events.push({ type: 'crunch', fall: fall });
        else if (impact > P.THUD_SPEED) events.push({ type: 'thud', strength: impact });
      }
    }

    if (ball.z < course.voidZ) {
      events.push({ type: 'fell' });
      return;
    }

    if (ball.grounded) {
      const under = course.tileAt(ball.x, ball.y);
      if (under && under.surface === 'wafer') {
        if (course.touchWafer(under, dt)) events.push({ type: 'crack' });
      }
      if (under && under.surface === 'goal') events.push({ type: 'goal' });
    }
  }

  /** Throws the ball upward, as a fizz vent does. */
  function launch(ball, power) {
    ball.vz = power;
    ball.grounded = false;
    ball.peakZ = ball.z;
  }

  /**
   * A good spot to put the ball back after a fall: solid, not about to
   * break, and not at an edge. Returns the tile center or null.
   */
  function safeSpot(course, x, y) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const t = course.tile(i, j);
    if (!t || t.gone || t.surface === 'wafer' || t.surface === 'goal') return null;
    const own = Course.tileHeight(t, 0.5, 0.5);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const n = course.tile(i + di, j + dj);
        if (!n || n.gone || n.surface === 'wafer') return null;
        if (Math.abs(Course.tileHeight(n, 0.5, 0.5) - own) > 0.6) return null;
      }
    }
    return { x: i + 0.5, y: j + 0.5 };
  }

  return { P, createBall, place, stepBall, launch, safeSpot, speedOf };
});
