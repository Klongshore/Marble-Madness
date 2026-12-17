/*
 * Sugarslope - a simple computer player that follows a course's center line.
 * It plays the demo behind the title screen, and the tests use it to check
 * that every course can be finished in time.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Autopilot = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class Autopilot {
    constructor(course, options) {
      const o = options || {};
      this.course = course;
      this.index = 0;
      this.look = o.look != null ? o.look : 2;
      this.cruise = o.cruise != null ? o.cruise : 3.6;
      this.narrowCruise = o.narrowCruise != null ? o.narrowCruise : 2.6;
      this.gain = o.gain != null ? o.gain : 1.4;
    }

    /** Goes back to the nearest center line point, e.g. after a respawn. */
    resync(ball) {
      let best = 0;
      let bestD = Infinity;
      const path = this.course.path;
      for (let n = 0; n < path.length; n++) {
        const d = Math.hypot(path[n].x - ball.x, path[n].y - ball.y);
        if (d < bestD) { bestD = d; best = n; }
      }
      this.index = best;
    }

    /** Things to steer around: pass the game's hazard list. */
    setHazards(list) {
      this.hazards = list || [];
    }

    input(ball) {
      const path = this.course.path;
      const last = path.length - 1;
      // Move along the line as the ball gets past points.
      let best = this.index;
      let bestD = Infinity;
      for (let n = this.index; n <= Math.min(last, this.index + 6); n++) {
        const d = Math.hypot(path[n].x - ball.x, path[n].y - ball.y);
        if (d < bestD) { bestD = d; best = n; }
      }
      this.index = best;
      const target = path[Math.min(last, this.index + this.look)];
      let dx = target.x - ball.x;
      let dy = target.y - ball.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-6) { dx /= d; dy /= d; }
      // Slow down where the path is narrow or about to turn.
      let want = this.cruise;
      for (let n = this.index; n <= Math.min(last, this.index + 3); n++) {
        if (path[n].w <= 2) want = Math.min(want, this.narrowCruise);
        if (path[n].dir !== path[this.index].dir) want = Math.min(want, this.narrowCruise);
      }
      // Lean away from bumpers and gumdrop guards close ahead.
      let sx = 0;
      let sy = 0;
      for (const h of this.hazards || []) {
        if (h.type !== 'bumper' && h.type !== 'guard' && h.type !== 'sweeper') continue;
        const ox = ball.x - h.x;
        const oy = ball.y - h.y;
        const od = Math.hypot(ox, oy);
        const reach = h.type === 'sweeper' ? 0.9 : 1.5;
        if (od > reach || od < 1e-6) continue;
        const ahead = -(ox * dx + oy * dy) / od; // 1 = straight ahead
        if (ahead < -0.2) continue;
        // Push sideways, across the direction of travel.
        let side = ox * -dy + oy * dx;
        if (Math.abs(side) < 0.05) side = 0.05;
        const push = (reach - od) / reach;
        sx += -dy * Math.sign(side) * push * 2.2;
        sy += dx * Math.sign(side) * push * 2.2;
      }
      const ax = (dx * want - ball.vx) * this.gain + sx;
      const ay = (dy * want - ball.vy) * this.gain + sy;
      const m = Math.hypot(ax, ay);
      if (m > 1) return { ax: ax / m, ay: ay / m };
      return { ax: ax, ay: ay };
    }
  }

  return { Autopilot };
});
