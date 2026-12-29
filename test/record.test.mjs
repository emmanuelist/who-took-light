import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stretches, cuts, tally, week, present, atWall, HOLD } from '../agent/record.mjs';
const T = Date.UTC(2026, 11, 29, 10), MIN = 60_000;
const r = (min, kind, on, session = 'a') => ({ at: T + min * MIN, kind, on, session });
const beats = (from, to, on, session) => Array.from({ length: to - from }, (_, i) => r(from + i, 'beat', on, session));
const short = (l) => l.map((s) => [s.state, Math.round((s.from - T) / MIN), Math.round((s.to - T) / MIN), s.startSeen, s.endSeen]);

test('a watched cut has both ends seen', () => {
  const l = stretches([r(0, 'open', true), ...beats(1, 10, true), r(10, 'off', false), ...beats(11, 30, false), r(30, 'on', true), r(31, 'beat', true)], T + 31 * MIN);
  assert.deepEqual(short(l), [['on', 0, 10, false, true], ['off', 10, 30, true, true], ['on', 30, 31, true, false]]);
  assert.deepEqual(cuts(l, T + 31 * MIN).map((c) => [c.ms / MIN, c.atLeast]), [[20, false]]);
});
test('silence after power on is not recorded, never off', () => {
  const l = stretches([r(0, 'open', true), r(1, 'beat', true)], T + 60 * MIN);
  assert.equal(l.at(-1).state, 'gap'); assert.equal(cuts(l, T + 60 * MIN).length, 0);
  assert.equal(present(l, [r(0, 'open', true), r(1, 'beat', true)], T + 60 * MIN).state, 'quiet');
});
test('silence after power off stays off while nobody has spoken', () => {
  const rs = [r(0, 'open', true), r(1, 'off', false), r(2, 'beat', false)], l = stretches(rs, T + 90 * MIN), p = present(l, rs, T + 90 * MIN);
  assert.equal(p.state, 'off'); assert.equal(p.silent, true); assert.equal(p.heard, T + 2 * MIN);
});
test('once the home speaks again, the unseen part stops counting as a cut', () => {
  const l = stretches([r(0, 'open', true), r(1, 'off', false), r(2, 'beat', false), r(300, 'open', true, 'b')], T + 301 * MIN), [c] = cuts(l, T + 301 * MIN);
  assert.equal(Math.round(c.ms / MIN), 1); assert.equal(c.atLeast, true); assert.equal(c.endSeen, false);
  assert.ok(tally(l, T, T + 300 * MIN).gap > 290 * MIN);
});
test('readings that arrive late fill the silence in', () => {
  const live = [r(0, 'open', true), r(1, 'beat', true)], late = [r(2, 'off', false), ...beats(3, 40, false), r(40, 'on', true)], now = T + 41 * MIN;
  assert.equal(stretches(live, now).at(-1).state, 'gap');
  const [c] = cuts(stretches([...live, ...late.reverse()], now), now); assert.equal(c.ms, 38 * MIN); assert.equal(c.atLeast, false);
});
test('a hidden page is not watching', () => {
  const l = stretches([r(0, 'open', true), r(1, 'hidden', null), r(2, 'open', false)], T + 3 * MIN);
  assert.deepEqual(l.map((s) => s.state), ['on', 'gap', 'off']); assert.equal(cuts(l, T + 3 * MIN)[0].startSeen, false);
});
test('a change noticed only by a routine beat has no exact moment', () => {
  const l = stretches([r(0, 'open', true), r(1, 'beat', false), r(2, 'beat', false)], T + 2 * MIN); assert.equal(cuts(l, T + 2 * MIN)[0].startSeen, false);
});
test('the newest page wins over an older one that disagrees', () => {
  const l = stretches([r(0, 'open', true, 'old'), r(1, 'open', false, 'new'), r(1.5, 'beat', true, 'old'), r(2, 'beat', false, 'new')], T + 2 * MIN);
  assert.deepEqual(l.map((s) => s.state), ['on', 'off']);
});
test('no readings: nothing is claimed', () => { assert.deepEqual(stretches([], T), []); assert.equal(present([], [], T).state, 'never'); assert.equal(tally([], T, T + MIN).gap, MIN); });
test('every minute lands in exactly one state', () => {
  const rs = [r(0, 'open', true), ...beats(1, 200, true), r(200, 'off', false), ...beats(201, 300, false), r(300, 'hidden', null), r(500, 'open', true, 'b')], now = T + 502 * MIN, w = week(stretches(rs, now), now, 'Africa/Lagos');
  for (const d of w) for (const h of d.hours) if (h.state !== 'later' && d.full) assert.equal(h.on + h.off + h.gap, 60);
  assert.equal(w.length, 7); assert.equal(w[6].date, '2026-12-29'); assert.equal(w[6].on + w[6].off + w[6].gap, now - atWall(2026, 12, 29, 0, 'Africa/Lagos'));
});
test('hours follow the home clock, including a clock change', () => {
  assert.equal(atWall(2026, 12, 29, 0, 'Africa/Lagos'), Date.UTC(2026, 11, 28, 23));
  assert.equal(atWall(2026, 7, 1, 0, 'Europe/London'), Date.UTC(2026, 5, 30, 23));
  assert.equal(atWall(2027, 3, 28, 12, 'Europe/London') - atWall(2027, 3, 28, 0, 'Europe/London'), 11 * 60 * MIN);
});
test('one missed beat is not silence', () => { const l = stretches([r(0, 'open', true), r(2.4, 'beat', true)], T + 3 * MIN); assert.deepEqual(l.map((s) => s.state), ['on']); assert.ok(HOLD > 2 * MIN); });
test('a phone that says it is leaving is told apart from one that falls silent', () => {
  const on = [r(0, 'open', true), r(1, 'beat', true)], went = [...on, { ...r(1.5, 'hidden', true), on: null }], say = (rs, now) => present(stretches(rs, now), rs, now);
  assert.equal(say(went, T + 60 * MIN).left, true); assert.equal(say(on, T + 60 * MIN).left, false); assert.equal(say(on, T + 60 * MIN).state, 'quiet'); assert.equal(say(on, T + 1.2 * MIN).left, false);
});
