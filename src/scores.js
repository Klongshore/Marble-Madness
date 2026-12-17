/*
 * Sugarslope - the top five scores, kept in the browser's local storage.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else (root.Sugarslope = root.Sugarslope || {}).Scores = mod;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'sugarslope.scores.v1';
  const SIZE = 5;
  const DEFAULTS = [
    { name: 'PIP', score: 12000, course: 4 },
    { name: 'TAFFY', score: 9000, course: 3 },
    { name: 'MINTY', score: 6500, course: 3 },
    { name: 'FIZZ', score: 4000, course: 2 },
    { name: 'WAFER', score: 2000, course: 1 },
  ];

  /** A storage that forgets everything, for when the browser has none. */
  function memoryStorage() {
    const data = {};
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); },
    };
  }

  function cleanName(name) {
    const s = String(name == null ? '' : name).replace(/[^A-Za-z0-9 ._-]/g, '').trim().toUpperCase();
    return (s || 'PIP').slice(0, 10);
  }

  class ScoreTable {
    constructor(storage) {
      this.storage = storage || memoryStorage();
      this.entries = this.load();
    }

    load() {
      try {
        const raw = this.storage.getItem(KEY);
        if (!raw) return DEFAULTS.map((e) => Object.assign({}, e));
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error('bad table');
        const good = parsed
          .filter((e) => e && typeof e.score === 'number' && isFinite(e.score))
          .map((e) => ({ name: cleanName(e.name), score: Math.max(0, Math.floor(e.score)), course: e.course | 0 }));
        good.sort((a, b) => b.score - a.score);
        return good.slice(0, SIZE);
      } catch (err) {
        return DEFAULTS.map((e) => Object.assign({}, e));
      }
    }

    save() {
      try {
        this.storage.setItem(KEY, JSON.stringify(this.entries));
      } catch (err) {
        // Storage may be full or turned off; the table still works this session.
      }
    }

    list() {
      return this.entries.map((e) => Object.assign({}, e));
    }

    qualifies(score) {
      if (!(score > 0)) return false;
      if (this.entries.length < SIZE) return true;
      return score > this.entries[this.entries.length - 1].score;
    }

    /** Adds a score and returns its place (0 = top), or -1 if it missed the table. */
    add(name, score, course) {
      if (!this.qualifies(score)) return -1;
      const entry = { name: cleanName(name), score: Math.floor(score), course: course | 0 };
      let at = this.entries.findIndex((e) => score > e.score);
      if (at < 0) at = this.entries.length;
      this.entries.splice(at, 0, entry);
      this.entries = this.entries.slice(0, SIZE);
      this.save();
      return at;
    }
  }

  return { ScoreTable, memoryStorage, cleanName, KEY, SIZE, DEFAULTS };
});
