/*
 * Sugarslope - draws the game on a 2D canvas.
 * Everything is drawn with shapes; there are no image files.
 */
(function (root, factory) {
  const req = typeof require === 'function';
  const S = root.Sugarslope || {};
  const mod = factory(
    req ? require('./iso.js') : S.Iso,
    req ? require('./course.js') : S.Course,
    req ? require('./physics.js') : S.Physics,
    req ? require('./hazards.js') : S.Hazards
  );
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Render = mod;
})(typeof self !== 'undefined' ? self : this, function (Iso, Course, Physics, Hazards) {
  'use strict';

  const SURFACE_COLORS = {
    taffy: '#c98a3a',
    mint: '#c9f3ec',
    wafer: '#e7bd78',
    boost: '#ff86bd',
    goal: '#ffd84d',
  };
  const SPRINKLES = ['#ff5d8f', '#5ec8ff', '#ffe066', '#8be07a', '#b48cff', '#ffffff'];
  const GUARD_COLORS = ['#ff7a3d', '#b05cff', '#ff3d6e', '#ffb02e'];
  const DEPTH = 1.2; // how thick the floating terraces look

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shade(hex, f) {
    const c = hexToRgb(hex);
    const r = Math.max(0, Math.min(255, Math.round(c[0] * f)));
    const g = Math.max(0, Math.min(255, Math.round(c[1] * f)));
    const b = Math.max(0, Math.min(255, Math.round(c[2] * f)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function hash(i, j, k) {
    let h = (i * 374761393 + j * 668265263 + (k || 0) * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }

  /** Brightness for a tile top, from its slope. */
  function slopeLight(tile) {
    const g = Course.tileGradient(tile);
    return 1 + 0.35 * g.gx + 0.18 * g.gy;
  }

  class Particles {
    constructor() { this.list = []; }
    add(p) { if (this.list.length < 400) this.list.push(p); }
    burst(x, y, z, n, opts) {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (opts.speed || 2) * (0.4 + Math.random() * 0.8);
        this.add({
          x: x, y: y, z: z,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          vz: (opts.up || 3) * (0.5 + Math.random()),
          life: opts.life || 1, age: 0,
          color: opts.colors[k % opts.colors.length],
          size: opts.size || 3,
          gravity: opts.gravity != null ? opts.gravity : 14,
          kind: opts.kind || 'dot',
        });
      }
    }
    update(dt) {
      for (const p of this.list) {
        p.age += dt;
        p.vz -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      this.list = this.list.filter((p) => p.age < p.life);
    }
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;
      this.width = 0;
      this.height = 0;
      this.camU = 0;
      this.camV = 0;
      this.camReady = false;
      this.time = 0;
      this.particles = new Particles();
      this.flash = null; // { text, sub, age, life, color }
      this.bumped = {}; // id -> seconds since hit, for squash
      this.clouds = [];
      for (let k = 0; k < 9; k++) {
        this.clouds.push({ x: Math.random(), y: Math.random() * 0.8, r: 30 + Math.random() * 50, s: 0.2 + Math.random() * 0.5 });
      }
      this.shardsAt = null;
    }

    resize(w, h, dpr) {
      this.dpr = dpr || 1;
      this.width = w;
      this.height = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
    }

    resetCamera() { this.camReady = false; this.particles.list = []; this.shardsAt = null; }

    showText(text, sub, life, color) {
      this.flash = { text: text, sub: sub || '', age: 0, life: life || 1.5, color: color || '#ff4f8b' };
    }

    /** Reacts to game events with particles and on-screen words. */
    handleEvents(game, events) {
      const b = game.ball;
      for (const e of events) {
        switch (e.type) {
          case 'course': this.resetCamera(); this.showText(game.course.name, 'Course ' + (game.courseIndex + 1) + ' of ' + game.specs.length, 2, '#7a3df0'); break;
          case 'go': this.showText('GO!', '', 0.9, '#ff4f8b'); break;
          case 'star':
            this.particles.burst(b.x, b.y, b.z + 0.5, 14, { colors: ['#ffe066', '#fff', '#ffb3cf'], speed: 2.5, up: 3, life: 0.8, size: 3 });
            this.showText('+2 sec', '', 0.8, '#e0a800');
            break;
          case 'crunch':
            this.shardsAt = { x: b.x, y: b.y, z: b.z };
            this.particles.burst(b.x, b.y, b.z + 0.3, 18, { colors: ['#4fb3ff', '#9ad8ff', '#2a7fd0', '#fff'], speed: 3, up: 4, life: 1.3, size: 4, kind: 'shard' });
            this.showText('CRUNCH!', 'Too big a drop', 1.4, '#d0302f');
            break;
          case 'fell': this.showText('OOPS!', '', 1.3, '#d0302f'); break;
          case 'respawned': this.shardsAt = null; break;
          case 'fizz':
            this.particles.burst(b.x, b.y, b.z, 12, { colors: ['#c9f6ff', '#ffffff', '#8fe3ff'], speed: 0.8, up: 6, life: 0.9, size: 3, gravity: 6 });
            break;
          case 'crack':
            this.particles.burst(b.x, b.y, b.z, 10, { colors: ['#c48a52', '#e7bd78'], speed: 1, up: 1, life: 1.2, size: 3 });
            break;
          case 'clear': this.showText('COURSE CLEAR!', '+' + e.bonus + ' points', 3, '#13a05b'); break;
          case 'finished': this.showText('YOU MADE IT!', 'Finish bonus +' + e.bonus, 4, '#13a05b'); break;
          case 'timeup': this.showText('TIME UP', '', 3, '#d0302f'); break;
          case 'boing':
            if (e.id != null) this.noteBump(e.id);
            this.particles.burst(b.x, b.y, b.z + 0.3, 5, { colors: ['#fff', '#ffd1e6'], speed: 1.5, up: 2, life: 0.4, size: 2 });
            break;
          default: break;
        }
      }
    }

    project(x, y, z) {
      const p = Iso.project(x, y, z);
      return { u: p.u - this.camU + this.width / 2, v: p.v - this.camV + this.height * 0.45 };
    }

    draw(game, dt, opts) {
      const o = opts || {};
      const ctx = this.ctx;
      this.time += dt;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const course = game.course;
      const pal = (course && course.palette) || { skyTop: '#ffd6e8', skyBottom: '#fff4d6', top: '#ffb3cf', side: '#e8a36b', sideDark: '#c27b45', trim: '#fff' };
      this.drawSky(pal);
      if (!course || !game.ball) return;

      // Follow the ball smoothly.
      const b = game.ball;
      const camZ = isFinite(b.z) ? Math.max(b.z, course.minZ) : course.minZ;
      const target = Iso.project(b.x, b.y, camZ);
      if (!this.camReady) {
        this.camU = target.u;
        this.camV = target.v;
        this.camReady = true;
      } else {
        const k = Math.min(1, dt * 5);
        this.camU += (target.u - this.camU) * k;
        this.camV += (target.v - this.camV) * k;
      }
      for (const id in this.bumped) this.bumped[id] += dt;
      this.particles.update(dt);

      const ground = course.groundAt(b.x, b.y);
      const ballSunk = !isFinite(ground) || b.z < ground - 0.05 || game.state === 'respawn';
      const ballCell = Math.floor(b.x) + ',' + Math.floor(b.y);

      // Tiles, back to front. A ball that is falling past an edge is drawn
      // with the tiles, so the terrace in front hides it.
      const W = course.width;
      const Hh = course.height;
      for (let d = 0; d <= W + Hh - 2; d++) {
        for (let i = Math.max(0, d - Hh + 1); i <= Math.min(W - 1, d); i++) {
          const j = d - i;
          const t = course.tile(i, j);
          if (t && !t.gone) this.drawTile(course, t, i, j, pal);
          if (ballSunk && game.state !== 'respawn' && ballCell === i + ',' + j) this.drawBall(game, b, null);
        }
      }

      // Everything standing on the ground, back to front.
      const sprites = [];
      for (const h of game.hazards) {
        if (h.type === 'star' && h.taken) continue;
        sprites.push({ depth: h.x + h.y, draw: () => this.drawHazard(h, game) });
      }
      if (!ballSunk) sprites.push({ depth: b.x + b.y + 0.01, draw: () => this.drawBall(game, b, ground) });
      sprites.sort((a, c) => a.depth - c.depth);
      for (const s of sprites) s.draw();

      this.drawParticles();
      if (this.shardsAt) this.drawShards(this.shardsAt);
      if (!o.noHud) this.drawHud(game);
      if (o.touch && o.touch.active) this.drawStick(o.touch);
      this.drawFlash(dt);
    }

    drawSky(pal) {
      const ctx = this.ctx;
      const g = ctx.createLinearGradient(0, 0, 0, this.height);
      g.addColorStop(0, pal.skyTop);
      g.addColorStop(1, pal.skyBottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (const c of this.clouds) {
        const x = ((c.x * (this.width + 300) - this.camU * c.s * 0.2) % (this.width + 300) + this.width + 300) % (this.width + 300) - 150;
        const y = ((c.y * this.height - this.camV * c.s * 0.1) % this.height + this.height) % this.height;
        ctx.beginPath();
        ctx.arc(x, y, c.r, 0, Math.PI * 2);
        ctx.arc(x + c.r * 0.9, y + c.r * 0.2, c.r * 0.7, 0, Math.PI * 2);
        ctx.arc(x - c.r * 0.9, y + c.r * 0.25, c.r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    poly(points, fill, stroke) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.moveTo(points[0].u, points[0].v);
      for (let k = 1; k < points.length; k++) ctx.lineTo(points[k].u, points[k].v);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    drawTile(course, t, i, j, pal) {
      const hAt = (fx, fy) => Course.tileHeight(t, fx, fy);
      const P = (fx, fy, dz) => this.project(i + fx, j + fy, hAt(fx, fy) + (dz || 0));
      const c00 = P(0, 0), c10 = P(1, 0), c11 = P(1, 1), c01 = P(0, 1);
      // Skip tiles far off screen.
      if (c11.v < -80 || c00.v > this.height + 200 || c10.u < -80 || c01.u > this.width + 80) return;

      // Side facing +y (lower left on screen).
      this.drawSide(course, t, i, j, 'S', pal);
      // Side facing +x (lower right on screen).
      this.drawSide(course, t, i, j, 'E', pal);

      // Top.
      let base = t.surface === 'frost' ? pal.top : SURFACE_COLORS[t.surface];
      let f = slopeLight(t) * (0.97 + hash(i, j) * 0.06);
      if (t.surface === 'wafer' && t.crumble > 0) f *= 1 - Math.min(0.35, t.crumble * 0.5);
      let jitter = { u: 0, v: 0 };
      if (t.surface === 'wafer' && t.crumble > 0.3) jitter = { u: (Math.random() - 0.5) * 2, v: (Math.random() - 0.5) * 2 };
      const top = [c00, c10, c11, c01].map((p) => ({ u: p.u + jitter.u, v: p.v + jitter.v }));
      this.poly(top, shade(base, f), 'rgba(0,0,0,0.06)');
      this.drawSurfaceDetail(t, i, j, P, pal);
    }

    drawSide(course, t, i, j, side, pal) {
      const n = side === 'S' ? course.tile(i, j + 1) : course.tile(i + 1, j);
      // The edge on our tile, from left to right on screen.
      const e0 = side === 'S' ? [0, 1] : [1, 1];
      const e1 = side === 'S' ? [1, 1] : [1, 0];
      const top0 = Course.tileHeight(t, e0[0], e0[1]);
      const top1 = Course.tileHeight(t, e1[0], e1[1]);
      let bot0;
      let bot1;
      if (n && !n.gone) {
        // The neighbor's matching edge.
        const m0 = side === 'S' ? [0, 0] : [0, 1];
        const m1 = side === 'S' ? [1, 0] : [0, 0];
        bot0 = Course.tileHeight(n, m0[0], m0[1]);
        bot1 = Course.tileHeight(n, m1[0], m1[1]);
        if (bot0 >= top0 - 0.01 && bot1 >= top1 - 0.01) return;
        bot0 = Math.min(bot0, top0);
        bot1 = Math.min(bot1, top1);
      } else {
        const low = Math.min(top0, top1) - DEPTH;
        bot0 = low;
        bot1 = low;
      }
      const a = this.project(i + e0[0], j + e0[1], top0);
      const b = this.project(i + e1[0], j + e1[1], top1);
      const c = this.project(i + e1[0], j + e1[1], bot1);
      const d = this.project(i + e0[0], j + e0[1], bot0);
      const color = side === 'S' ? pal.side : pal.sideDark;
      this.poly([a, b, c, d], color, null);
      // A jam stripe through the middle of the cake layer.
      const mid0 = (top0 + bot0) / 2;
      const mid1 = (top1 + bot1) / 2;
      if (top0 - bot0 > 0.4) {
        const s0 = this.project(i + e0[0], j + e0[1], mid0 + 0.06);
        const s1 = this.project(i + e1[0], j + e1[1], mid1 + 0.06);
        const s2 = this.project(i + e1[0], j + e1[1], mid1 - 0.06);
        const s3 = this.project(i + e0[0], j + e0[1], mid0 - 0.06);
        this.poly([s0, s1, s2, s3], shade(color, 0.8), null);
      }
      // Frosting edge along the top.
      const f0 = this.project(i + e0[0], j + e0[1], top0 - 0.09);
      const f1 = this.project(i + e1[0], j + e1[1], top1 - 0.09);
      this.poly([a, b, f1, f0], pal.trim, null);
    }

    drawSurfaceDetail(t, i, j, P, pal) {
      const ctx = this.ctx;
      switch (t.surface) {
        case 'frost': {
          for (let k = 0; k < 2; k++) {
            const fx = 0.15 + hash(i, j, k + 1) * 0.7;
            const fy = 0.15 + hash(j, i, k + 7) * 0.7;
            const p = P(fx, fy, 0.005);
            ctx.fillStyle = SPRINKLES[Math.floor(hash(i + k, j, 3) * SPRINKLES.length)];
            ctx.save();
            ctx.translate(p.u, p.v);
            ctx.rotate(hash(i, j, k + 11) * Math.PI);
            ctx.fillRect(-3, -1, 6, 2);
            ctx.restore();
          }
          break;
        }
        case 'taffy': {
          const p = P(0.5, 0.5, 0.005);
          ctx.strokeStyle = 'rgba(255,230,170,0.6)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(p.u, p.v, 12, 5, 0, this.time * 0.6 + hash(i, j) * 6, this.time * 0.6 + hash(i, j) * 6 + 3.5);
          ctx.stroke();
          break;
        }
        case 'mint': {
          const a = P(0.2, 0.3, 0.005);
          const b = P(0.7, 0.8, 0.005);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(a.u, a.v);
          ctx.lineTo(b.u, b.v);
          ctx.stroke();
          break;
        }
        case 'wafer': {
          ctx.strokeStyle = 'rgba(150,95,40,0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let k = 1; k < 3; k++) {
            const a = P(k / 3, 0.05, 0.005), b = P(k / 3, 0.95, 0.005);
            const c = P(0.05, k / 3, 0.005), d = P(0.95, k / 3, 0.005);
            ctx.moveTo(a.u, a.v); ctx.lineTo(b.u, b.v);
            ctx.moveTo(c.u, c.v); ctx.lineTo(d.u, d.v);
          }
          ctx.stroke();
          break;
        }
        case 'boost': {
          const d = Course.DIRS[t.boostDir || 'E'];
          const phase = (this.time * 1.5) % 1;
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let k = 0; k < 2; k++) {
            const s = (phase + k * 0.5) % 1;
            // A chevron pointing the way the strip pushes.
            const cx = 0.5 + d[0] * (s - 0.5) * 0.8;
            const cy = 0.5 + d[1] * (s - 0.5) * 0.8;
            const tip = P(cx + d[0] * 0.12, cy + d[1] * 0.12, 0.005);
            const l = P(cx - d[1] * 0.2, cy + d[0] * 0.2, 0.005);
            const r = P(cx + d[1] * 0.2, cy - d[0] * 0.2, 0.005);
            ctx.moveTo(l.u, l.v); ctx.lineTo(tip.u, tip.v); ctx.lineTo(r.u, r.v);
          }
          ctx.stroke();
          break;
        }
        case 'goal': {
          const colors = ['#ff6b8b', '#ffb84d', '#fff27a', '#7ce38b', '#6cc6ff', '#b48cff'];
          const k = Math.floor((i + j + this.time * 4) % colors.length);
          const a = P(0.1, 0.45, 0.005), b = P(0.9, 0.45, 0.005), c = P(0.9, 0.55, 0.005), dd = P(0.1, 0.55, 0.005);
          this.poly([a, b, c, dd], colors[k], null);
          break;
        }
        default: break;
      }
    }

    drawBall(game, b, ground) {
      const ctx = this.ctx;
      if (game.state === 'respawn' && game.respawnReason === 'crunch') return;
      const R = Physics.P.RADIUS;
      const rpx = 13;
      if (ground != null && isFinite(ground)) {
        const s = this.project(b.x, b.y, ground);
        const lift = Math.max(0, b.z - ground);
        const k = Math.max(0.3, 1 - lift * 0.25);
        ctx.fillStyle = 'rgba(60,20,40,' + (0.28 * k) + ')';
        ctx.beginPath();
        ctx.ellipse(s.u, s.v, rpx * 1.1 * k, rpx * 0.5 * k, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const c = this.project(b.x, b.y, b.z + R);
      const g = ctx.createRadialGradient(c.u - 4, c.v - 5, 2, c.u, c.v, rpx);
      g.addColorStop(0, '#d9f1ff');
      g.addColorStop(0.35, '#5cbcff');
      g.addColorStop(1, '#1f6fc4');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.u, c.v, rpx, 0, Math.PI * 2);
      ctx.fill();
      // Speckles that turn as Pip rolls.
      const dots = [[0, 0, '#ffe066'], [2.1, 1.0, '#ff6b9a'], [4.2, 2.3, '#ffffff'], [1.0, 3.7, '#8be07a']];
      for (const dt of dots) {
        const ax = b.rollX / R + dt[0];
        const ay = b.rollY / R + dt[1];
        const px = Math.sin(ax);
        const py = Math.sin(ay);
        const pz = Math.cos(ax) * Math.cos(ay);
        if (pz < 0.1) continue;
        const su = (px - py) * 0.62 * rpx;
        const sv = (px + py) * 0.31 * rpx - pz * 0.35 * rpx;
        ctx.fillStyle = dt[2];
        ctx.beginPath();
        ctx.arc(c.u + su, c.v + sv, 1.6 + pz * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(c.u - 4, c.v - 5, 4, 2.6, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    drawShards(at) {
      // Leftover bits where Pip cracked; the flying bits are particles.
      const ctx = this.ctx;
      const s = this.project(at.x, at.y, at.z);
      ctx.fillStyle = '#2a7fd0';
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3;
        ctx.beginPath();
        ctx.moveTo(s.u + Math.cos(a) * 10, s.v + Math.sin(a) * 4);
        ctx.lineTo(s.u + Math.cos(a + 0.4) * 14, s.v + Math.sin(a + 0.4) * 6);
        ctx.lineTo(s.u + Math.cos(a + 0.2) * 6, s.v + Math.sin(a + 0.2) * 3 - 3);
        ctx.fill();
      }
    }

    drawHazard(h, game) {
      const ctx = this.ctx;
      switch (h.type) {
        case 'star': {
          const bob = Math.sin(this.time * 3 + h.id) * 0.08;
          const c = this.project(h.x, h.y, h.z + 0.5 + bob);
          const sx = Math.cos(this.time * 2.5 + h.id);
          ctx.save();
          ctx.translate(c.u, c.v);
          ctx.scale(Math.max(0.15, Math.abs(sx)), 1);
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const r = k % 2 ? 4.5 : 11;
            const a = -Math.PI / 2 + (k * Math.PI) / 5;
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fillStyle = '#ffe066';
          ctx.fill();
          ctx.strokeStyle = '#e0a800';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'guard': {
          const base = this.project(h.x, h.y, h.z);
          const squash = 1 + Math.sin(this.time * 8 + h.id) * 0.06;
          const color = GUARD_COLORS[h.id % GUARD_COLORS.length];
          ctx.fillStyle = 'rgba(60,20,40,0.25)';
          ctx.beginPath();
          ctx.ellipse(base.u, base.v, 15, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          const w = 15 / squash;
          const hgt = 24 * squash;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(base.u - w, base.v);
          ctx.quadraticCurveTo(base.u - w, base.v - hgt, base.u, base.v - hgt);
          ctx.quadraticCurveTo(base.u + w, base.v - hgt, base.u + w, base.v);
          ctx.closePath();
          ctx.fill();
          // Sugar coating.
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          for (let k = 0; k < 6; k++) {
            ctx.fillRect(base.u - w * 0.7 + hash(h.id, k) * w * 1.4, base.v - hgt * (0.2 + hash(k, h.id) * 0.6), 2, 2);
          }
          // Eyes that watch Pip.
          const b = game.ball;
          const look = Iso.project(b.x - h.x, b.y - h.y, 0);
          const ll = Math.hypot(look.u, look.v) || 1;
          const lx = (look.u / ll) * 1.5;
          const ly = (look.v / ll) * 1.5;
          for (const s of [-5, 5]) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(base.u + s, base.v - hgt * 0.6, 3.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#2b1030';
            ctx.beginPath();
            ctx.arc(base.u + s + lx, base.v - hgt * 0.6 + ly, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'bumper': {
          const t = this.bumped[h.id];
          const squash = t != null && t < 0.25 ? 1 - Math.sin((t / 0.25) * Math.PI) * 0.25 : 1;
          const base = this.project(h.x, h.y, h.z);
          const topZ = 0.55 * squash;
          const top = this.project(h.x, h.y, h.z + topZ);
          const rx = 16 * (2 - squash);
          const ry = 8 * (2 - squash);
          ctx.fillStyle = '#ffd1e6';
          ctx.beginPath();
          ctx.ellipse(base.u, base.v, rx, ry, 0, 0, Math.PI);
          ctx.lineTo(top.u - rx, top.v);
          ctx.ellipse(top.u, top.v, rx, ry, 0, Math.PI, 0, true);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fff7fb';
          ctx.beginPath();
          ctx.ellipse(top.u, top.v, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(200,120,160,0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
          break;
        }
        case 'sweeper': {
          const peg = this.project(h.x, h.y, h.z);
          const pegTop = this.project(h.x, h.y, h.z + 0.45);
          for (const end of Hazards.armEnds(h)) {
            const e = this.project(end.x, end.y, h.z + 0.3);
            const s = this.project(h.x, h.y, h.z + 0.3);
            ctx.lineCap = 'round';
            ctx.strokeStyle = '#4a0f1c';
            ctx.lineWidth = 9;
            ctx.beginPath(); ctx.moveTo(s.u, s.v); ctx.lineTo(e.u, e.v); ctx.stroke();
            ctx.strokeStyle = '#e0283f';
            ctx.lineWidth = 6;
            ctx.beginPath(); ctx.moveTo(s.u, s.v); ctx.lineTo(e.u, e.v); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 5]);
            ctx.lineDashOffset = -this.time * 20;
            ctx.beginPath(); ctx.moveTo(s.u, s.v); ctx.lineTo(e.u, e.v); ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.fillStyle = '#fff';
          ctx.fillRect(peg.u - 5, pegTop.v, 10, peg.v - pegTop.v);
          ctx.fillStyle = '#e0283f';
          for (let k = 0; k < 3; k++) ctx.fillRect(peg.u - 5, pegTop.v + k * 5 + 1, 10, 2);
          ctx.beginPath();
          ctx.ellipse(pegTop.u, pegTop.v, 6, 3, 0, 0, Math.PI * 2);
          ctx.fillStyle = '#ffd1e6';
          ctx.fill();
          break;
        }
        case 'vent': {
          const c = this.project(h.x, h.y, h.z + 0.01);
          const active = Hazards.ventActive(h);
          const t = ((h.clock % h.period) + h.period) % h.period;
          const soon = h.period - t < 0.5;
          ctx.fillStyle = '#5a7bd6';
          ctx.beginPath();
          ctx.ellipse(c.u, c.v, 15, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = active ? '#d9fbff' : soon ? '#a9e8ff' : '#3a55a8';
          ctx.beginPath();
          ctx.ellipse(c.u, c.v, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (active) {
            const g = ctx.createLinearGradient(0, c.v - 70, 0, c.v);
            g.addColorStop(0, 'rgba(200,245,255,0)');
            g.addColorStop(1, 'rgba(200,245,255,0.75)');
            ctx.fillStyle = g;
            ctx.fillRect(c.u - 9, c.v - 70, 18, 70);
          }
          if (active || soon) {
            ctx.fillStyle = 'rgba(255,255,255,0.9)';
            for (let k = 0; k < (active ? 6 : 2); k++) {
              const yy = ((this.time * (active ? 140 : 40) + k * 23 + h.id * 7) % 60);
              ctx.beginPath();
              ctx.arc(c.u + Math.sin(k * 2 + this.time * 5) * 6, c.v - yy, 2 + (k % 2), 0, Math.PI * 2);
              ctx.fill();
            }
          }
          break;
        }
        default: break;
      }
    }

    drawParticles() {
      const ctx = this.ctx;
      for (const p of this.particles.list) {
        const s = this.project(p.x, p.y, p.z);
        const a = 1 - p.age / p.life;
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = p.color;
        if (p.kind === 'shard') {
          ctx.beginPath();
          ctx.moveTo(s.u, s.v - p.size);
          ctx.lineTo(s.u + p.size, s.v + p.size);
          ctx.lineTo(s.u - p.size, s.v + p.size * 0.6);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(s.u, s.v, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    noteBump(id) { this.bumped[id] = 0; }

    drawHud(game) {
      const ctx = this.ctx;
      const W = this.width;
      ctx.textBaseline = 'top';
      // Clock.
      const t = Math.max(0, game.timeLeft);
      const low = t < 10 && (game.state === 'playing' || game.state === 'respawn');
      const blink = low && Math.floor(this.time * 4) % 2 === 0;
      this.pill(W / 2 - 58, 10, 116, 50);
      ctx.textAlign = 'center';
      ctx.font = 'bold 34px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = blink ? '#ff2f4f' : low ? '#d0302f' : '#5b2a86';
      ctx.fillText(Math.ceil(t).toString(), W / 2, 16);
      ctx.font = 'bold 11px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#8a5aa8';
      ctx.fillText('SECONDS', W / 2, 46);
      // Score and course.
      ctx.textAlign = 'left';
      this.pill(10, 10, 170, 50);
      ctx.fillStyle = '#5b2a86';
      ctx.font = 'bold 22px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText(String(game.score).padStart(6, '0'), 22, 16);
      ctx.font = 'bold 11px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#8a5aa8';
      ctx.fillText('SCORE   \u2605 ' + game.starsTaken, 22, 42);
      ctx.textAlign = 'right';
      this.pill(W - 190, 10, 180, 50);
      ctx.fillStyle = '#5b2a86';
      ctx.font = 'bold 15px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillText(game.course.name, W - 22, 16);
      ctx.font = 'bold 11px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.fillStyle = '#8a5aa8';
      ctx.fillText('COURSE ' + (game.courseIndex + 1) + ' / ' + game.specs.length, W - 22, 40);
      // How far along.
      const p = game.progress();
      const bw = Math.min(320, W - 40);
      const bx = (W - bw) / 2;
      const by = this.height - 22;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      this.roundRect(bx, by, bw, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#ff6fa5';
      this.roundRect(bx, by, Math.max(10, bw * p), 10, 5);
      ctx.fill();
    }

    roundRect(x, y, w, h, r) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    pill(x, y, w, h) {
      this.ctx.fillStyle = 'rgba(255,255,255,0.82)';
      this.roundRect(x, y, w, h, 14);
      this.ctx.fill();
    }

    drawStick(touch) {
      const ctx = this.ctx;
      ctx.strokeStyle = 'rgba(91,42,134,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(touch.sx, touch.sy, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,111,165,0.6)';
      ctx.beginPath();
      ctx.arc(touch.kx, touch.ky, 20, 0, Math.PI * 2);
      ctx.fill();
    }

    drawFlash(dt) {
      const f = this.flash;
      if (!f) return;
      f.age += dt;
      if (f.age > f.life) { this.flash = null; return; }
      const ctx = this.ctx;
      const a = Math.min(1, (f.life - f.age) * 3, f.age * 8);
      const pop = 1 + Math.max(0, 0.25 - f.age) * 1.2;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(this.width / 2, this.height * 0.3);
      ctx.scale(pop, pop);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 44px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      if (f.sub) {
        ctx.font = 'bold 18px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeText(f.sub, 0, 38);
        ctx.fillStyle = '#5b2a86';
        ctx.fillText(f.sub, 0, 38);
      }
      ctx.restore();
    }
  }

  return { Renderer, shade, hexToRgb, hash, slopeLight, Particles };
});
