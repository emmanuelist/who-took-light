import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compare } from '../scripts/compare.mjs';
import { settle } from '../agent/claims.mjs';
import { makeHome } from '../agent/home.mjs';
import { openStore } from '../agent/store.mjs';
import '../web/words.js';

test('the table in the README is what the comparison really prints', () => {
  assert.deepEqual(compare(), { 'Silence rule': { invented: 2, missed: 2, wrong: 303, blank: 0 }, 'This agent': { invented: 0, missed: 0, wrong: 0, blank: 180 } });
});
test('naming the cut is not giving a reason for it', () => {
  const cause = (quote) => settle([{ what: 'cause', quote }], `Dear customer, ${quote}.`, [2026, 12, 29], 'Africa/Lagos').length;
  for (const q of ['an outage in your area', 'power outage', 'interruption of supply to your location']) assert.equal(cause(q), 0, q); for (const q of ['a fault on the 11kV feeder', 'transformer get wahala', 'planned maintenance', 'load shedding']) assert.equal(cause(q), 1, q);
});
test('a quiet home says what this does first, then what was last seen; a visitor\u2019s page keeps to the plug', () => {
  const R = { home: { tz: 'Africa/Lagos', words: { on: 'On', off: 'Off', lang: 'en' } }, state: 'quiet', left: true, before: 'on', heard: Date.UTC(2026, 11, 29, 12, 38), now: Date.UTC(2026, 11, 29, 16), cuts: [] };
  const w = Words.tell(R); assert.equal(w.phrase, 'Power goes. Agent stays.'); assert.equal(w.since, 'Power last seen on at 13:38'); assert.equal(Words.tell(R, true).phrase, 'Power last seen on.');
});
test('only a real Box link is ever shown', () => {
  const box = (link) => { const store = openStore(':memory:'), h = makeHome({ home: { place: 'x', tz: 'UTC', words: {}, box: link }, store, now: Date.now, log() {} }); const v = h.view().home.box; store.close(); return v; };
  assert.equal(box('https://app.box.com/s/abc123'), 'https://app.box.com/s/abc123'); for (const bad of [undefined, 'javascript:alert(1)', 'https://box.com.evil.example/s/abc', 'http://app.box.com/s/abc']) assert.equal(box(bad), null);
});
