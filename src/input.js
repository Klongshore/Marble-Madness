/*
 * Sugarslope - keyboard, mouse (like a trackball), touch and gamepad.
 * All of them push in screen directions; this turns that into a push on
 * the ground, so "up the screen" always rolls Pip up the screen.
 */
(function (root, factory) {
  const Iso = typeof require === 'function' ? require('./iso.js') : root.Sugarslope.Iso;
  const mod = factory(Iso);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Input = mod;
})(typeof self !== 'undefined' ? self : this, function (Iso) {
  'use strict';

  const MOUSE_FULL_SPEED = 650; // pixels per second of mouse travel for a full push
  const MOUSE_MAX = 1.4;
  const STICK_RADIUS = 50; // touch pixels for a full push
  const DEADZONE = 0.2;

  /** Screen push (u right, v down; length up to 1) to a push on the ground. */
  function screenToGround(u, v, maxLen) {
    const len = Math.hypot(u, v);
    if (len < 1e-6) return { ax: 0, ay: 0 };
    const m = Math.min(len, maxLen || 1);
    const d = Iso.screenDirToWorld(u, v);
    return { ax: d.x * m, ay: d.y * m };
  }

  /** Mouse travel in pixels over dt seconds to a screen push. */
  function mouseToScreen(du, dv, dt) {
    if (!(dt > 0)) return { u: 0, v: 0 };
    const speed = Math.hypot(du, dv) / dt;
    if (speed < 1e-6) return { u: 0, v: 0 };
    const m = Math.min(MOUSE_MAX, speed / MOUSE_FULL_SPEED);
    const len = Math.hypot(du, dv);
    return { u: (du / len) * m, v: (dv / len) * m };
  }

  function keysToScreen(keys) {
    let u = 0;
    let v = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) u -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) u += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) v -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) v += 1;
    const len = Math.hypot(u, v);
    return len > 0 ? { u: u / len, v: v / len } : { u: 0, v: 0 };
  }

  function stickToScreen(x, y) {
    const len = Math.hypot(x, y);
    if (len < DEADZONE) return { u: 0, v: 0 };
    const m = Math.min(1, (len - DEADZONE) / (1 - DEADZONE));
    return { u: (x / len) * m, v: (y / len) * m };
  }

  class Input {
    constructor(target) {
      this.target = target;
      this.keys = new Set();
      this.mouseU = 0;
      this.mouseV = 0;
      this.mousePush = { u: 0, v: 0 };
      this.touch = { active: false, id: null, sx: 0, sy: 0, kx: 0, ky: 0 };
      this.enabled = true;
      if (target && target.addEventListener) this.attach(target);
    }

    attach(el) {
      const doc = el.ownerDocument || document;
      doc.addEventListener('keydown', (e) => {
        if (/^(Arrow|Key[WASD])/.test(e.code)) {
          this.keys.add(e.code);
          if (e.code.indexOf('Arrow') === 0) e.preventDefault();
        }
      });
      doc.addEventListener('keyup', (e) => this.keys.delete(e.code));
      const win = doc.defaultView || window;
      win.addEventListener('blur', () => this.keys.clear());
      doc.addEventListener('mousemove', (e) => {
        const locked = doc.pointerLockElement === el;
        if (!locked && e.target !== el) return;
        this.mouseU += e.movementX || 0;
        this.mouseV += e.movementY || 0;
      });
      el.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        const r = el.getBoundingClientRect();
        this.touch = { active: true, id: t.identifier, sx: t.clientX - r.left, sy: t.clientY - r.top, kx: t.clientX - r.left, ky: t.clientY - r.top };
        e.preventDefault();
      }, { passive: false });
      el.addEventListener('touchmove', (e) => {
        const r = el.getBoundingClientRect();
        for (const t of e.changedTouches) {
          if (t.identifier !== this.touch.id) continue;
          let dx = t.clientX - r.left - this.touch.sx;
          let dy = t.clientY - r.top - this.touch.sy;
          const d = Math.hypot(dx, dy);
          if (d > STICK_RADIUS) { dx *= STICK_RADIUS / d; dy *= STICK_RADIUS / d; }
          this.touch.kx = this.touch.sx + dx;
          this.touch.ky = this.touch.sy + dy;
        }
        e.preventDefault();
      }, { passive: false });
      const end = (e) => {
        for (const t of e.changedTouches) if (t.identifier === this.touch.id) this.touch.active = false;
      };
      el.addEventListener('touchend', end);
      el.addEventListener('touchcancel', end);
    }

    clear() {
      this.keys.clear();
      this.mouseU = this.mouseV = 0;
      this.mousePush = { u: 0, v: 0 };
      this.touch.active = false;
    }

    readGamepad() {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return { u: 0, v: 0 };
      const pads = navigator.getGamepads();
      for (const p of pads) {
        if (p && p.axes && p.axes.length >= 2) {
          const s = stickToScreen(p.axes[0], p.axes[1]);
          if (s.u || s.v) return s;
        }
      }
      return { u: 0, v: 0 };
    }

    /** The push for this frame, on the ground plane. */
    read(dt) {
      // Mouse: a quick flick gives a strong push that fades out fast.
      const fresh = mouseToScreen(this.mouseU, this.mouseV, dt);
      this.mouseU = this.mouseV = 0;
      const fade = Math.exp(-dt / 0.07);
      this.mousePush = {
        u: this.mousePush.u * fade + fresh.u * (1 - fade),
        v: this.mousePush.v * fade + fresh.v * (1 - fade),
      };
      if (!this.enabled) return { ax: 0, ay: 0 };
      const k = keysToScreen(this.keys);
      const g = this.readGamepad();
      let tu = 0;
      let tv = 0;
      if (this.touch.active) {
        tu = (this.touch.kx - this.touch.sx) / STICK_RADIUS;
        tv = (this.touch.ky - this.touch.sy) / STICK_RADIUS;
      }
      const u = k.u + g.u + tu + this.mousePush.u * 1.6;
      const v = k.v + g.v + tv + this.mousePush.v * 1.6;
      return screenToGround(u, v, MOUSE_MAX);
    }
  }

  return { Input, screenToGround, mouseToScreen, keysToScreen, stickToScreen, MOUSE_FULL_SPEED, MOUSE_MAX };
});
