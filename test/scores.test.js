'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Scores = require('../src/scores.js');

test('emptyStorage_load_showsTheStarterTable', () => {
  const t = new Scores.ScoreTable(Scores.memoryStorage());
  assert.equal(t.list().length, Scores.SIZE);
  assert.equal(t.list()[0].name, 'PIP');
});

test('bigScore_add_goesToTheTopAndPushesTheLastOneOff', () => {
  const t = new Scores.ScoreTable(Scores.memoryStorage());
  const place = t.add('kim', 50000, 6);
  assert.equal(place, 0);
  const list = t.list();
  assert.equal(list.length, 5);
  assert.deepEqual(list[0], { name: 'KIM', score: 50000, course: 6 });
  assert.ok(!list.some((e) => e.name === 'WAFER'));
});

test('middleScore_add_landsInOrder', () => {
  const t = new Scores.ScoreTable(Scores.memoryStorage());
  assert.equal(t.add('Bo', 7000, 3), 2);
  const s = t.list().map((e) => e.score);
  assert.deepEqual(s, [...s].sort((a, b) => b - a));
});

test('smallOrZeroScore_qualifiesAndAdd_isTurnedAway', () => {
  const t = new Scores.ScoreTable(Scores.memoryStorage());
  assert.equal(t.qualifies(100), false);
  assert.equal(t.qualifies(0), false);
  assert.equal(t.add('Low', 100, 1), -1);
  assert.equal(t.list().length, 5);
});

test('savedTable_newTableOnSameStorage_remembersIt', () => {
  const store = Scores.memoryStorage();
  new Scores.ScoreTable(store).add('Ana', 30000, 5);
  const again = new Scores.ScoreTable(store);
  assert.equal(again.list()[0].name, 'ANA');
});

test('brokenSavedData_load_fallsBackToTheStarterTable', () => {
  const store = Scores.memoryStorage();
  store.setItem(Scores.KEY, '{not json');
  assert.equal(new Scores.ScoreTable(store).list()[0].name, 'PIP');
  store.setItem(Scores.KEY, JSON.stringify([{ name: 'X', score: 'lots' }, { name: 'ok', score: 10 }]));
  assert.deepEqual(new Scores.ScoreTable(store).list(), [{ name: 'OK', score: 10, course: 0 }]);
});

test('storageThatThrows_add_stillKeepsTheScoreThisSession', () => {
  const bad = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
  const t = new Scores.ScoreTable(bad);
  assert.equal(t.add('Zed', 99999, 6), 0);
  assert.equal(t.list()[0].name, 'ZED');
});

test('oddNames_cleanName_keepsShortSafeUppercase', () => {
  assert.equal(Scores.cleanName('  pip<script>  '), 'PIPSCRIPT');
  assert.equal(Scores.cleanName(''), 'PIP');
  assert.equal(Scores.cleanName('abcdefghijklmnop'), 'ABCDEFGHIJ');
  assert.equal(Scores.cleanName(null), 'PIP');
});
