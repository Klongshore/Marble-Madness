/*
 * A small stand-in for a browser page, so the real scripts from index.html
 * can run in Node: a canvas that accepts every drawing call, elements with
 * event listeners, a frame clock and localStorage.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

/** A 2D context that accepts any call and counts them. */
function fakeContext() {
  const calls = { count: 0, bad: [] };
  const gradient = { addColorStop() {} };
  const target = { canvas: null, calls };
  return new Proxy(target, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      if (key === 'measureText') return (s) => ({ width: String(s).length * 8 });
      return (...args) => {
        calls.count++;
        for (const a of args) if (typeof a === 'number' && !isFinite(a)) calls.bad.push(String(key));
      };
    },
    set(t, key, value) {
      t[key] = value;
      return true;
    },
  });
}

function fakeCanvas() {
  const ctx = fakeContext();
  const canvas = fakeElement('canvas', 'game');
  canvas.getContext = () => ctx;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
  canvas.ctx = ctx;
  return canvas;
}

function fakeElement(tag, id) {
  const listeners = {};
  const classes = new Set();
  return {
    tagName: tag.toUpperCase(),
    id: id || '',
    value: '',
    textContent: '',
    innerHTML: '',
    children: [],
    style: {},
    className: '',
    listeners,
    classList: {
      toggle(name, on) { if (on === undefined ? !classes.has(name) : on) classes.add(name); else classes.delete(name); },
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    appendChild(child) { this.children.push(child); return child; },
    focus() {},
    fire(type, extra) {
      const e = Object.assign({ type, target: this, code: '', preventDefault() {}, changedTouches: [] }, extra);
      for (const fn of listeners[type] || []) fn(e);
      return e;
    },
  };
}

/** Loads index.html's scripts into a fresh page and returns controls for it. */
function loadPage() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);

  const elements = {};
  for (const id of ids) elements[id] = id === 'game' ? fakeCanvas() : fakeElement('div', id);
  const store = new Map();
  const frames = [];
  let now = 0;
  const doc = fakeElement('document');
  Object.assign(doc, {
    hidden: false,
    pointerLockElement: null,
    getElementById: (id) => elements[id] || null,
    createElement: (tag) => fakeElement(tag),
  });
  const win = fakeElement('window');
  Object.assign(win, {
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 1,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    document: doc,
    console,
    Math, JSON, Date, Object, Array, Set, Map, Number, String, Proxy, isFinite, Infinity, NaN,
    performance: { now: () => now },
    requestAnimationFrame: (fn) => frames.push(fn),
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
  });
  doc.defaultView = win;
  win.window = win;
  win.self = win;
  const context = vm.createContext(win);
  for (const src of scripts) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, src), 'utf8'), context, { filename: src });
  }

  return {
    win,
    doc,
    el: (id) => elements[id],
    store,
    scripts,
    /** Runs n animation frames, dt seconds apart. */
    frames(n, dt) {
      for (let k = 0; k < n; k++) {
        now += (dt || 1 / 60) * 1000;
        const due = frames.splice(0);
        for (const fn of due) fn(now);
      }
    },
    key(code, type) { return doc.fire(type || 'keydown', { code }); },
  };
}

module.exports = { loadPage, fakeContext, fakeCanvas };
