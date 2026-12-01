'use strict';
// 💜 PV Recommended: saved picks, share links and the copy-to-message text.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLogic } = require('./extract');

test('reconcile keeps PV picks: renames followed, merged custom spots remapped, unknown ids and duplicates dropped', () => {
  const { reconcile, SEED, V1_RENAMES } = loadLogic();
  const out = reconcile({ schemaVersion: 3, visited: [], plan: [], customItems: [
    { id: 'c_1_ab', name: 'central park', categories: ['parks'], moods: [], custom: true },
    { id: 'c_2_cd', name: 'My Secret Garden', categories: ['parks'], moods: [], custom: true },
  ], pv: ['katzs', 'c_1_ab', 'c_2_cd', 'ghost-spot', 'katzs', 42] }, SEED, V1_RENAMES);
  assert.equal(out.schemaVersion, 4);
  assert.deepEqual(out.pv, [V1_RENAMES.katzs, 'central-park', 'c_2_cd']);
  const fresh = reconcile({ schemaVersion: 3, visited: ['statue-of-liberty'], plan: [], customItems: [] }, SEED);
  assert.deepEqual(fresh.pv, [], 'v3 data upgrades with an empty list');
  assert.deepEqual(fresh.visited, ['statue-of-liberty']);
});

test('makeStore keeps PV picks across a save and reload', () => {
  const { makeStore, SEED } = loadLogic();
  const data = {};
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
  const s = makeStore(storage);
  const st = s.load(SEED, {});
  st.pv.push('statue-of-liberty', 'central-park');
  s.save(st);
  assert.deepEqual(makeStore(storage).load(SEED, {}).pv, ['statue-of-liberty', 'central-park']);
});

test('share link round trip: only catalog spots travel, renamed and unknown ids handled, old hash replaced', () => {
  const { pvShareUrl, parsePvHash, SEED, V1_RENAMES } = loadLogic();
  const url = pvShareUrl('https://prashanthi03.github.io/nyc-things-to-do/#old', ['statue-of-liberty', 'c_9_zz', 'central-park'], SEED);
  assert.equal(url, 'https://prashanthi03.github.io/nyc-things-to-do/#pv=statue-of-liberty,central-park');
  assert.deepEqual(parsePvHash(url.slice(url.indexOf('#')), SEED), ['statue-of-liberty', 'central-park']);
  assert.deepEqual(parsePvHash('#pv=katzs,nope,central-park,central-park', SEED, V1_RENAMES), [V1_RENAMES.katzs, 'central-park']);
  assert.deepEqual(parsePvHash('#pv=', SEED), []);
  assert.deepEqual(parsePvHash('#pv=%E0%A4%A,central-park', SEED), ['central-park'], 'a broken escape is skipped, not fatal');
  assert.equal(parsePvHash('#something-else', SEED), null);
  assert.equal(parsePvHash('', SEED), null);
  assert.equal(pvShareUrl('file:///x/index.html', [], SEED), 'file:///x/index.html#pv=');
});

test('pvListText groups picks by borough (Jersey City first) with area and blurb, and adds the link', () => {
  const { pvListText } = loadLogic();
  const items = [
    { name: 'Central Park', area: 'Manhattan', blurb: 'The big green one.' },
    { name: 'Katz\'s Delicatessen', area: 'Lower East Side', blurb: 'Pastrami.' },
    { name: 'Liberty State Park', area: 'Jersey City', blurb: 'Skyline views.' },
    { name: 'My Spot', area: '' },
  ];
  const text = pvListText(items, 'https://x.example/#pv=a');
  const lines = text.split('\n');
  assert.equal(lines[0], '💜 PV Recommended: NYC & Jersey City (4)');
  assert.ok(text.indexOf('Jersey City\n• Liberty State Park: Skyline views.') !== -1);
  assert.ok(text.indexOf('Manhattan\n• Central Park: The big green one.\n• Katz\'s Delicatessen (Lower East Side): Pastrami.') !== -1);
  assert.ok(text.indexOf('Jersey City') < text.indexOf('Manhattan'));
  assert.ok(text.indexOf('• My Spot') !== -1);
  assert.equal(lines[lines.length - 1], 'See them all: https://x.example/#pv=a');
  assert.ok(!pvListText([], null).includes('See them all'));
});
