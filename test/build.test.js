'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { build } = require('../tools/build-page.js');

test('singlePageBuild_run_inlinesEveryScriptAndStyle', () => {
  const html = build();
  assert.equal(/<script src=/.test(html), false);
  assert.equal(/<link rel="stylesheet"/.test(html), false);
  assert.equal((html.match(/<script>/g) || []).length, 12);
  assert.ok(html.includes('<style>'));
});

test('singlePageBuild_eachInlineScript_isValidJavaScript', () => {
  const html = build();
  const bodies = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(bodies.length, 12);
  for (const code of bodies) assert.doesNotThrow(() => new vm.Script(code));
});
