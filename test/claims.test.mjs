import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clean, clockTimes, namedDays, settle, byWords, compare } from '../agent/claims.mjs';
import { createServer } from 'node:http';
import { makeReader, askModel } from '../agent/reader.mjs';
import { openStore } from '../agent/store.mjs';
import { makeServer } from '../agent/server.mjs';
const MIN = 60_000, HOUR = 60 * MIN, tz = 'Africa/Lagos', D0 = Date.UTC(2026, 11, 28, 23), at = (h, m = 0) => D0 + h * HOUR + m * MIN, day = [2026, 12, 29], wall = (t) => t && new Date(t + HOUR).toISOString().slice(5, 16);
/** Watched every minute from 06:00, with the power off between the given times. */
const watched = (off = [], from = at(6), to = at(20)) => { const rs = [], dark = (t) => off.some(([a, b]) => t >= a && t < b); for (let t = from; t <= to; t += MIN) { const on = !dark(t), was = !dark(t - MIN); rs.push({ at: t, session: 'a', got: t, on, kind: t === from ? 'open' : on === was ? 'beat' : on ? 'on' : 'off' }); } return rs; };
const check = (what, quote, rs, now = at(20)) => compare(settle([{ what, quote }], quote, day, tz), rs, now, tz)[0];

test('clock times are read as written, and never guessed', () => {
  const t = (s) => clockTimes(s).map((c) => `${c.h}:${String(c.m).padStart(2, '0')}${c.half ? '?' : ''}`);
  assert.deepEqual(t('at 7:40am'), ['7:40']); assert.deepEqual(t('9:00 a.m. to 5:00 p.m.'), ['9:00', '17:00']); assert.deepEqual(t('by 6 PM'), ['18:00']); assert.deepEqual(t('0740hrs'), ['7:40']); assert.deepEqual(t('12:30am and 12:30 pm'), ['0:30', '12:30']); assert.deepEqual(t('14.20'), ['14:20']); assert.deepEqual(t('at 7:40'), ['7:40?']); assert.deepEqual(t('07:40'), ['7:40']); assert.deepEqual(t('noon'), ['12:00']); assert.deepEqual(t('an 11kV feeder, 132kV line, 25:10, 13:75'), []);
});
test('days are read from the message, counted from the day it arrived', () => {
  const n = (s) => namedDays(s, day).map((d) => d.join('-')); assert.deepEqual(n('yesterday at 9'), ['2026-12-28']); assert.deepEqual(n('on 13 March 2026'), ['2026-3-13']); assert.deepEqual(n('March 13'), ['2027-3-13'], 'the nearest one'); assert.deepEqual(n('13 to 15 January'), ['2027-1-13', '2027-1-15']); assert.deepEqual(n('December 28 and 29'), ['2026-12-28', '2026-12-29']); assert.deepEqual(n('December 28 to 5pm'), ['2026-12-28']); assert.deepEqual(n('2 January'), ['2027-1-2']); assert.deepEqual(n('on Sunday'), ['2026-12-27']); assert.deepEqual(n('2026-12-29'), ['2026-12-29']); assert.deepEqual(n('soon'), []);
});
test('a quote that is not in the message is thrown away', () => {
  const m = 'Supply was interrupted at 7:40am today due to a fault.', got = settle([{ what: 'went_off', quote: '6:10am today' }, { what: 'cause', quote: 'a fault' }, { what: 'sabotage', quote: 'a fault' }, { what: 'came_back', quote: 9 }, null], m, day, tz); assert.deepEqual(got.map((c) => c.what), ['cause']); assert.deepEqual(settle('nonsense', m, day, tz), []);
});
test('unclear times stay unclear', () => {
  const w = (what, q, m = q) => settle([{ what, quote: q }], m, day, tz)[0]; assert.equal(w('went_off', 'at 7:40').why, 'half'); assert.equal(w('went_off', 'at 7:40', 'off at 7:40, back at 14:20').why, null); assert.equal(w('planned_from', '9am to 5pm').why, 'several'); assert.equal(w('expected_back', 'as soon as possible').why, 'no time'); assert.equal(w('planned_from', '9am', '13 March and 14 March from 9am').why, 'which day');
  const night = settle([{ what: 'went_off', quote: '11pm yesterday' }, { what: 'came_back', quote: '2am' }], 'Off 11pm yesterday, back 2am', day, tz); assert.deepEqual(night.map((c) => wall(c.at)), ['12-28T23:00', '12-29T02:00']);
});
test('they say it came back, and the record saw it still off', () => { const rs = watched([[at(7, 12), at(10, 2)]]); const a = check('went_off', 'at 7:40am', rs), b = check('came_back', 'by 9:15am', rs); assert.equal(a.verdict, 'differs'); assert.match(a.text, /07:12 on 29 December, 28 min earlier/); assert.equal(b.verdict, 'differs'); assert.match(b.letter, /came back by 09:15 on 29 December\. My record shows it came back at 10:02 on 29 December, 47 min later/); });
test('"by" is true of any earlier moment, "at" is not', () => { const rs = watched([[at(7, 12), at(8)]]); for (const [w, q, v] of [['came_back', 'by 9:15am', 'agrees'], ['came_back', 'at 9:15am', 'differs'], ['expected_back', 'at 9:15am', 'agrees'], ['planned_to', '9:15am', 'agrees']]) { const c = check(w, q, rs); assert.equal(c.verdict, v, `${w} ${q}`); if (v === 'agrees') { assert.equal(c.letter, null); assert.match(c.text, /08:00 on 29 December, before the time they give/); } }
  const m = 'Damage caused by 11kV fault. Power was fully restored by 9:15am.', [c] = settle([{ what: 'came_back', quote: '9:15am' }], m, day, tz); assert.equal(c.by, true, 'found just before the quote'); assert.equal(settle([{ what: 'came_back', quote: 'restored at 9:15am' }], 'Caused by 11 faults, restored at 9:15am', day, tz)[0].by, false); });
test('power can only come back from a cut that had already begun', () => { const rs = watched([[at(14, 26), at(15)]]), c = check('came_back', 'at 14:05', rs); assert.equal(c.verdict, 'differs'); assert.match(c.text, /saw the power on at 14:05 on 29 December, and off from 14:26/); assert.match(c.letter, /was on at that time/); assert.equal(check('came_back', 'at 14:05', watched([[at(14, 26), at(15)]], at(14, 20))).verdict, 'unknown', 'nobody was watching yet');
  const two = check('came_back', 'at 14:05', watched([[at(13, 31), at(13, 40)], [at(14, 26), at(15)]])); assert.match(two.text, /come back at 13:40 on 29 December, 25 min earlier/); });
test('within five minutes counts as agreeing', () => { const rs = watched([[at(7, 38), at(9, 18)]]); assert.equal(check('went_off', '7:40am', rs).verdict, 'agrees'); assert.equal(check('came_back', '9:15am', rs).verdict, 'agrees'); assert.equal(check('came_back', '9:15am', rs).letter, null); });
test('when nobody was watching, the record says so and the letter claims nothing', () => {
  const rs = watched([], at(12), at(14)); for (const w of ['went_off', 'came_back']) { const c = check(w, '7:40am', rs); assert.equal(c.verdict, 'unknown'); assert.equal(c.letter, null); }
  assert.equal(check('went_off', '7:40am', watched([[at(8), at(9)]], at(8))).verdict, 'unknown', 'already off when the watching began'); assert.equal(check('went_off', '9:40am', watched([[at(8), at(11)]], at(8))).verdict, 'differs', 'but already off before their time is a real difference');
});
test('a home that went silent in a cut is not used to say the power stayed off', () => { const rs = watched([[at(7), at(24)]], at(6), at(8)); const c = check('came_back', '9:15am', rs); assert.equal(c.verdict, 'unknown'); assert.match(c.text, /last saw it off at 08:00/); assert.match(check('came_back', '7:30am', rs).letter, /still off at 08:00/); });
test('the power was on the whole time they name, or their time has not come yet', () => { assert.match(check('went_off', '10am', watched()).letter, /power was on at that time/); assert.match(check('expected_back', '11pm', watched([[at(19), at(24)]])).text, /hasn.t come yet/); });
test('personal details are taken out before a model sees the message, and dates and times are kept', () => {
  const c = clean('Dear Mr Paul Ade,\nYour meter 0123 4567 8901 and 45011223344 on 2026-12-29 at 0740hrs. Call +234 803 123 4567 or a.b@c.com, https://x.y/z'); for (const x of ['Paul', '4567', '45011223344', '803', 'a.b@c.com', 'x.y']) assert.ok(!c.includes(x), x); for (const x of ['2026-12-29', '0740hrs', 'Dear customer']) assert.ok(c.includes(x), x); assert.ok(clean('Dear valued customer, hi').startsWith('Dear valued customer'));
});
test('with no model, plain sentences are still read and mixed ones are left alone', () => { const m = 'Supply was interrupted at 7:40am today. Power was restored at 9:15am. It went off at 1pm and was restored at 2pm.'; assert.deepEqual(byWords(m).map((c) => c.what), ['went_off', 'came_back']); assert.deepEqual(byWords('We expect supply to be restored by 5pm.').map((c) => c.what), ['expected_back']); assert.deepEqual(byWords('The office opens at 8am.'), []); });
test('the reader asks once per message, stops at the daily limit, and survives a broken answer', async () => {
  let n = 0, t = Date.UTC(2026, 11, 29); const store = openStore(join(mkdtempSync(join(tmpdir(), 'wtl-')), 'r.db')), make = (ask) => makeReader({ store, now: () => t, find: async () => 'x', ask, limit: 3, log() {} }), good = make(async () => { n++; return { claims: [], model: 'm' }; }); await good('one'); await good('one'); assert.equal(n, 1); assert.equal(await make(async () => { throw new Error('busy'); })('two'), null); await good('three'); assert.equal(await good('four'), null, 'the limit'); assert.equal(n, 2); t += 24 * HOUR; assert.ok(await good('four'));
});
test('the page can ask, nonsense is refused, and the message is not kept', async (t) => {
  const data = mkdtempSync(join(tmpdir(), 'wtl-')), clock = { t: at(20) }; writeFileSync(join(data, 'key'), 'a-test-key-long-enough-to-use'); writeFileSync(join(data, 'home.json'), JSON.stringify({ place: 'x', tz, words: { on: 'a', off: 'b' } })); let saw = '';
  const a = makeServer({ data, now: () => clock.t, log() {}, reader: { find: async () => 'x', ask: async (_, text) => { saw = text; return { claims: [{ what: 'came_back', quote: '9:15am' }], model: 'm:free' }; } } }); await new Promise((ok) => a.server.listen(0, '127.0.0.1', ok)); t.after(() => { a.server.closeAllConnections(); a.server.close(); a.guests.close(); a.store.close(); });
  const rs = watched([[at(7, 12), at(10, 2)]], at(6), at(12)).map(({ at, kind, on }) => ({ at, kind, on })); a.store.save({ session: 'page-one', sent: at(12), readings: rs }, at(12)); const post = async (b, h = { 'x-from': 'letter' }) => { const r = await fetch(`http://127.0.0.1:${a.server.address().port}/api/claims`, { method: 'POST', headers: h, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const ok = await post({ text: 'Dear Mr Paul, power came back at 9:15am.', on: '2026-12-29' }); assert.equal(ok.how, 'model'); assert.match(ok.checks[0].letter, /47 min later/); assert.ok(!saw.includes('Paul')); for (const b of [{}, { text: 'short', on: '2026-12-29' }, { text: 'long enough text', on: 'x' }, { text: 'long enough text', on: '2020-01-01' }, { text: 'x'.repeat(4000), on: '2026-12-29' }, null]) assert.equal((await post(b)).status, 400); assert.equal((await post({ text: 'long enough text', on: '2026-12-29' }, {})).status, 400);
  assert.ok(!JSON.stringify(a.store.remember(`asked ${new Date(clock.t).toISOString().slice(0, 10)}`)).includes('9:15'));
});
test('when the first free model is busy, the others are asked, and only then does it give up', async (t) => {
  const asked = []; let up = true; const s = createServer(async (q, r) => { let b = ''; for await (const c of q) b += c; const j = JSON.parse(b); asked.push([j.models[0].split('/')[0], j.reasoning]); if (up && j.models[0].startsWith('z-ai')) return r.end(JSON.stringify({ model: 'z-ai/glm', choices: [{ message: { content: 'Sure: {"claims":[]}' } }] })); r.statusCode = 429; r.end('{"error":{"code":429}}'); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => { s.closeAllConnections(); s.close(); }); const base = `http://127.0.0.1:${s.address().port}`;
  assert.deepEqual(await askModel(base, 'hello'), { claims: [], model: 'z-ai/glm' }); assert.deepEqual(asked, [['nvidia', { enabled: false }], ['z-ai', { effort: 'low' }]]); up = false; await assert.rejects(askModel(base, 'hello'), /No model answered \(429\)/);
});
test('a time nobody was watching up to is never called a contradiction', () => {
  // Off when first seen at 10:08, watched until 10:14, then nobody until 11:20.
  const patchy = [...watched([[at(10), at(11)]], at(10, 8), at(10, 14)), ...watched([[at(11), at(12)]], at(11, 20), at(11, 21))];
  for (const [w, q] of [['went_off', 'at 10:30am'], ['came_back', 'at 10:45am']]) assert.equal(check(w, q, patchy, at(16)).verdict, 'unknown', w);
  assert.match(check('went_off', 'at 10:30am', patchy, at(16)).letter, /already off by 10:08 on 29 December\. I have no readings for part of the time in between\. Is this the same cut\?/);
  // A cut seen to start, then the phone stops watching. Their later time might be a second cut.
  const left = watched([[at(15, 3), at(16)]], at(14), at(15, 5)), c = check('went_off', 'at 3:30pm', left, at(17)); left.push({ at: at(15, 6), session: 'a', got: at(15, 6), kind: 'hidden', on: null });
  const d = check('went_off', 'at 3:30pm', left, at(17)); assert.equal(d.verdict, 'unknown'); assert.match(d.text, /saw it go off at 15:03 on 29 December, 27 min earlier\. Nobody was watching/); assert.equal(c.verdict, 'unknown', 'nor does silence after it');
  // Seen coming back, then a gap, then their time.
  const back = [...watched([[at(9), at(10)]], at(8), at(10, 20)), ...watched([], at(11, 30), at(12))]; assert.equal(check('came_back', 'at 11am', back, at(12)).verdict, 'unknown'); assert.equal(check('came_back', 'at 10:18am', back, at(12)).verdict, 'differs', 'watched all the way');
});
test('minutes apart always match the two times shown, whatever the seconds were', () => {
  const rs = watched([[at(15, 3) + 40_000, at(17)]], at(6) + 40_000), c = check('went_off', 'The power went off at 3:30pm', rs); assert.equal(c.verdict, 'differs'); assert.match(c.letter, /15:03.*27\s?min earlier/);
});
