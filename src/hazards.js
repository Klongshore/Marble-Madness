/*
 * Sugarslope - things on the course besides the ground:
 *   star     sugar star, worth points and extra seconds
 *   guard    gumdrop guard, pacing back and forth across the path
 *   sweeper  licorice sweeper, arms turning around a peg
 *   bumper   marshmallow bumper, very bouncy
 *   vent     fizz vent, throws the ball up now and then
 */
(function (root, factory) {
  const Physics = typeof require === 'function' ? require('./physics.js') : root.Sugarslope.Physics;
  const mod = factory(Physics);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Hazards = mod;
})(typeof self !== 'undefined' ? self : this, function (Physics) {
  'use strict';

  const H = {
    STAR_RADIUS: 0.6,
    STAR_POINTS: 250,
    STAR_SECONDS: 2,
    GUARD_RADIUS: 0.38,
    GUARD_SPEED: 1.6,
    GUARD_KICK: 3.5,
    ARM_WIDTH: 0.12,
    HUB_RADIUS: 0.22,
    BUMPER_RADIUS: 0.45,
    BUMPER_KICK: 5,
    VENT_RADIUS: 0.55,
    VENT_POWER: 8,
    VENT_PERIOD: 2.4,
    VENT_BURST: 0.5,
    REACH_Z: 0.8, // how far apart in height things can be and still touch
  };

  function createHazards(course) {
    const list = course.items.map((it) => {
      const h = { type: it.type, id: it.id, x: it.x, y: it.y, z: 0, vx: 0, vy: 0 };
      switch (it.type) {
        case 'star':
          h.taken = false;
          break;
        case 'guard': {
          h.ax = it.ax; h.ay = it.ay; h.bx = it.bx; h.by = it.by;
          h.len = Math.max(0.01, Math.hypot(h.bx - h.ax, h.by - h.ay));
          h.speed = it.speed || H.GUARD_SPEED;
          h.u = it.phase != null ? it.phase : 0; // 0..1 along the line
          h.forward = true;
          h.radius = it.radius || H.GUARD_RADIUS;
          setGuardPos(h);
          break;
        }
        case 'sweeper':
          h.arm = it.arm || 1.6;
          h.arms = it.arms || 2;
          h.spin = it.spin != null ? it.spin : 1.6; // radians per second
          h.angle = it.angle || 0;
          break;
        case 'bumper':
          h.radius = it.radius || H.BUMPER_RADIUS;
          break;
        case 'vent':
          h.period = it.period || H.VENT_PERIOD;
          h.burst = it.burst || H.VENT_BURST;
          h.power = it.power || H.VENT_POWER;
          h.clock = it.phase || 0;
          h.cooldown = 0;
          break;
        default:
          throw new Error('Unknown course item: ' + it.type);
      }
      h.z = course.groundAt(h.x, h.y);
      if (!isFinite(h.z)) h.z = 0;
      return h;
    });
    return list;
  }

  function setGuardPos(h) {
    h.x = h.ax + (h.bx - h.ax) * h.u;
    h.y = h.ay + (h.by - h.ay) * h.u;
  }

  function ventActive(h) {
    const t = ((h.clock % h.period) + h.period) % h.period;
    return t < h.burst;
  }

  function updateHazards(list, course, dt) {
    for (const h of list) {
      switch (h.type) {
        case 'guard': {
          const ox = h.x, oy = h.y;
          const step = (h.speed * dt) / h.len;
          if (h.forward) {
            h.u += step;
            if (h.u >= 1) { h.u = 2 - h.u; h.forward = false; }
          } else {
            h.u -= step;
            if (h.u <= 0) { h.u = -h.u; h.forward = true; }
          }
          h.u = Math.max(0, Math.min(1, h.u));
          setGuardPos(h);
          h.vx = (h.x - ox) / dt;
          h.vy = (h.y - oy) / dt;
          const g = course.groundAt(h.x, h.y);
          if (isFinite(g)) h.z = g;
          break;
        }
        case 'sweeper':
          h.angle += h.spin * dt;
          break;
        case 'vent':
          h.clock += dt;
          if (h.cooldown > 0) h.cooldown -= dt;
          break;
        default:
          break;
      }
    }
  }

  // Bounce the ball off something moving at (svx, svy) along normal (nx, ny).
  function bounce(ball, nx, ny, svx, svy, restitution, kick) {
    const rvx = ball.vx - svx;
    const rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      ball.vx -= (1 + restitution) * vn * nx;
      ball.vy -= (1 + restitution) * vn * ny;
    }
    ball.vx += nx * kick;
    ball.vy += ny * kick;
  }

  function circleHit(ball, cx, cy, r) {
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const d = Math.hypot(dx, dy);
    const reach = Physics.P.RADIUS + r;
    if (d >= reach) return null;
    if (d < 1e-6) return { nx: 1, ny: 0, overlap: reach };
    return { nx: dx / d, ny: dy / d, overlap: reach - d };
  }

  function pushOut(ball, course, hit) {
    const nx = ball.x + hit.nx * hit.overlap;
    const ny = ball.y + hit.ny * hit.overlap;
    // Don't shove the ball into a wall.
    const g = course.groundAt(nx, ny);
    if (!(g > ball.z + Physics.P.STEP)) {
      ball.x = nx;
      ball.y = ny;
    }
  }

  function armEnds(h) {
    const out = [];
    for (let k = 0; k < h.arms; k++) {
      const a = h.angle + (k * Math.PI * 2) / h.arms;
      out.push({ x: h.x + Math.cos(a) * h.arm, y: h.y + Math.sin(a) * h.arm });
    }
    return out;
  }

  /** Checks the ball against everything; changes the ball and pushes events. */
  function collide(list, ball, course, events) {
    for (const h of list) {
      const dz = Math.abs(ball.z - h.z);
      switch (h.type) {
        case 'star':
          if (!h.taken && Math.hypot(ball.x - h.x, ball.y - h.y) < H.STAR_RADIUS && ball.z - h.z < 1.4 && ball.z - h.z > -0.6) {
            h.taken = true;
            events.push({ type: 'star', id: h.id });
          }
          break;
        case 'guard': {
          if (dz > H.REACH_Z) break;
          const hit = circleHit(ball, h.x, h.y, h.radius);
          if (hit) {
            pushOut(ball, course, hit);
            bounce(ball, hit.nx, hit.ny, h.vx, h.vy, 0.6, H.GUARD_KICK);
            events.push({ type: 'boing', what: 'guard', id: h.id });
          }
          break;
        }
        case 'bumper': {
          if (dz > H.REACH_Z) break;
          const hit = circleHit(ball, h.x, h.y, h.radius);
          if (hit) {
            pushOut(ball, course, hit);
            bounce(ball, hit.nx, hit.ny, 0, 0, 0.9, H.BUMPER_KICK);
            events.push({ type: 'boing', what: 'bumper', id: h.id });
          }
          break;
        }
        case 'sweeper': {
          if (dz > H.REACH_Z) break;
          const hub = circleHit(ball, h.x, h.y, H.HUB_RADIUS);
          if (hub) {
            pushOut(ball, course, hub);
            bounce(ball, hub.nx, hub.ny, 0, 0, 0.5, 1);
          }
          for (const end of armEnds(h)) {
            const sx = end.x - h.x;
            const sy = end.y - h.y;
            const len2 = sx * sx + sy * sy;
            let t = ((ball.x - h.x) * sx + (ball.y - h.y) * sy) / len2;
            t = Math.max(0, Math.min(1, t));
            const qx = h.x + sx * t;
            const qy = h.y + sy * t;
            const hit = circleHit(ball, qx, qy, H.ARM_WIDTH);
            if (hit) {
              // The arm's own speed at the touching point.
              const rx = qx - h.x;
              const ry = qy - h.y;
              const avx = -h.spin * ry;
              const avy = h.spin * rx;
              pushOut(ball, course, hit);
              bounce(ball, hit.nx, hit.ny, avx, avy, 0.4, 1.5);
              events.push({ type: 'whack' });
            }
          }
          break;
        }
        case 'vent': {
          if (!ventActive(h) || h.cooldown > 0 || !ball.grounded) break;
          if (dz > 0.3) break;
          if (Math.hypot(ball.x - h.x, ball.y - h.y) < H.VENT_RADIUS) {
            Physics.launch(ball, h.power);
            h.cooldown = 0.4;
            events.push({ type: 'fizz' });
          }
          break;
        }
        default:
          break;
      }
    }
  }

  return { H, createHazards, updateHazards, collide, ventActive, armEnds };
});
