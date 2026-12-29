import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../agent/server.mjs';
import { makeAlarm } from '../agent/alarm.mjs';
import { HOLD } from '../agent/record.mjs';
const KEY = 'a-test-key-long-enough-to-use', MIN = 60_000, home = { place: 'Test home', tz: 'Africa/Lagos', promise: 12, words: { on: 'On', off: 'Off', lang: 'en' } };
async function start(t, clock = { t: Date.now() }) {
  const data = mkdtempSync(join(tmpdir(), 'wtl-')); writeFileSync(join(data, 'key'), KEY + '\n'); writeFileSync(join(data, 'home.json'), JSON.stringify(home));
  const a = makeServer({ data, now: () => clock.t, log() {} }); await new Promise((ok) => a.server.listen(0, '127.0.0.1', ok)); t.after(() => { a.server.close(); a.store.close(); });
  const url = `http://127.0.0.1:${a.server.address().port}`;
  return { ...a, clock, url, post: (body, key = KEY) => fetch(`${url}/api/readings`, { method: 'POST', headers: { 'x-key': key }, body: typeof body === 'string' ? body : JSON.stringify(body) }), get: async () => (await fetch(`${url}/api/record`)).json() };
}
const batch = (sent, readings, session = 'page-one') => ({ session, sent, readings });

test('no key, wrong key, broken body and unknown readings are all refused, and nothing is saved', async (t) => {
  const s = await start(t), ok = [{ at: s.clock.t, kind: 'beat', on: true }];
  assert.equal((await s.post(batch(s.clock.t, ok), 'wrong')).status, 403); assert.equal((await s.post(batch(s.clock.t, ok), '')).status, 403);
  for (const b of ['{', 'null', batch(s.clock.t, []), batch(s.clock.t, [{ at: 1, kind: 'beat', on: true }]), batch(s.clock.t, [{ at: s.clock.t, kind: 'boom', on: true }]), batch(s.clock.t, [{ at: s.clock.t, kind: 'beat' }]), batch(s.clock.t, ok, 'x')]) assert.equal((await s.post(b)).status, 400, JSON.stringify(b));
  assert.equal((await s.post(batch(s.clock.t, [...ok, { at: s.clock.t, kind: 'boom' }]))).status, 400); assert.equal((await s.get()).state, 'never');
});
test('sending the same readings twice changes nothing', async (t) => {
  const s = await start(t), b = batch(s.clock.t, [{ at: s.clock.t - MIN, kind: 'open', on: true }, { at: s.clock.t, kind: 'off', on: false }]);
  assert.equal((await (await s.post(b)).json()).saved, 2); s.clock.t += 5000; assert.equal((await (await s.post(b)).json()).saved, 0); const v = await s.get(); assert.equal(v.state, 'off'); assert.equal(v.sinceSeen, true); assert.equal(v.cuts.length, 1);
});
test('a home clock that is an hour wrong still gives the right time', async (t) => {
  const s = await start(t), wrong = s.clock.t + 60 * MIN; await s.post(batch(wrong, [{ at: wrong - 2000, kind: 'open', on: true }])); assert.equal((await s.get()).heard, s.clock.t - 2000);
});
test('a phone clock five seconds fast still keeps what was seen, in order', async (t) => {
  const s = await start(t), t0 = s.clock.t, fast = 5000; await s.post(batch(t0 + fast, [{ at: t0 + fast - 60_000, kind: 'open', on: true }, { at: t0 + fast - 4000, kind: 'off', on: false }, { at: t0 + fast - 100, kind: 'on', on: true }, { at: t0 + fast, kind: 'beat', on: true }]));
  const v = await s.get(); assert.equal(v.state, 'on'); assert.deepEqual(v.cuts.map((c) => [c.startSeen, c.endSeen]), [[true, true]]);
});
test('the wifi dies with the power: silence first, then the true time fills in', async (t) => {
  const s = await start(t), t0 = s.clock.t; await s.post(batch(t0, [{ at: t0, kind: 'open', on: true }])); assert.equal(s.due(), t0 + HOLD + 1000);
  s.clock.t = t0 + HOLD + 2000; assert.equal(s.notice(true).state, 'quiet'); assert.equal(s.due(), null, 'nothing left to wait for'); assert.equal((await s.get()).state, 'quiet');
  s.clock.t = t0 + 40 * MIN; const rs = [{ at: t0 + MIN, kind: 'off', on: false }, ...Array.from({ length: 37 }, (_, i) => ({ at: t0 + (2 + i) * MIN, kind: 'beat', on: false })), { at: t0 + 39 * MIN, kind: 'on', on: true }];
  await s.post(batch(s.clock.t, rs)); const v = await s.get(); assert.equal(v.state, 'on'); assert.deepEqual(v.cuts.map((c) => [c.from, c.ms, c.atLeast]), [[t0 + MIN, 38 * MIN, false]]); assert.deepEqual(v.notices.map((n) => [n.state, n.woke]), [['on', 0], ['quiet', 1], ['on', 0]]);
});
test('the phone says the power is off, then goes silent: the silence is noticed too, and the power still counts as off', async (t) => {
  const s = await start(t), t0 = s.clock.t; await s.post(batch(t0, [{ at: t0 - MIN, kind: 'open', on: true }, { at: t0, kind: 'off', on: false }])); assert.equal(s.due(), t0 + HOLD + 1000);
  s.clock.t = t0 + HOLD + 1000; s.ring(true); let v = await s.get(); assert.equal(v.state, 'off'); assert.deepEqual([v.notices[0].state, v.notices[0].woke], ['quiet-off', 1]); assert.equal(s.due(), null, 'noticed once, not every second');
  s.clock.t += 5 * MIN; await s.post(batch(s.clock.t, [{ at: s.clock.t, kind: 'beat', on: false }])); v = await s.get(); assert.equal(v.notices[0].state, 'off'); assert.equal(v.state, 'off');
});
test('the key and the data folder cannot be fetched', async (t) => { const s = await start(t); for (const p of ['/key', '/data/key', '/../data/key', '/home.json', '/record.db', '/agent/server.mjs']) assert.equal((await fetch(s.url + p)).status, 404); const body = JSON.stringify(await s.get()); assert.ok(!body.includes(KEY) && !body.includes('page-one')); });
test('the alarm sleeps until a reading is overdue, wakes on silence, and never sleeps on a visitor', async () => {
  let t = 0, at = 160_000, busy = true; const slept = [], rang = []; const a = makeAlarm({ due: () => at, busy: () => busy, hold: () => false, now: () => t, onRing: (w) => { rang.push(w); at = null; }, sleep: async (ms) => { slept.push(ms); t += ms; } });
  for (t = 0; t <= 20_000; t += 1000) await a.step(); assert.equal(slept.length, 0, 'a visitor is reading'); busy = false; t = 21_000; while (!slept.length) { await a.step(); if (!slept.length) t += 1000; }
  assert.equal(t, 160_000); await a.step(); assert.deepEqual(rang, [true]); await a.step(); assert.equal(slept.length, 1);
});
test('an empty or short key stops the agent from starting', () => { for (const k of ['', '\n', 'short']) { const data = mkdtempSync(join(tmpdir(), 'wtl-')); writeFileSync(join(data, 'key'), k); writeFileSync(join(data, 'home.json'), JSON.stringify(home)); assert.throws(() => makeServer({ data }), /key file/); } });
test('filing never holds up a reading, keeps the Sprite awake while it runs, and shows only what Box confirmed', async (t) => {
  let release; const gate = new Promise((ok) => { release = ok; }), names = []; const data = mkdtempSync(join(tmpdir(), 'wtl-')), clock = { t: Date.now() }; writeFileSync(join(data, 'key'), KEY); writeFileSync(join(data, 'home.json'), JSON.stringify(home));
  const filing = { find: async () => 'http://box', client: () => ({ folder: async (n) => { names.push(n); return '1'; }, find: async () => null, create: async () => { await gate; return { id: '7', sha1: 'x' }; } }) };
  const a = makeServer({ data, now: () => clock.t, log() {}, filing }); await new Promise((ok) => a.server.listen(0, '127.0.0.1', ok)); t.after(() => { a.server.closeAllConnections(); a.server.close(); a.store.close(); }); const url = `http://127.0.0.1:${a.server.address().port}`;
  const r = await fetch(`${url}/api/readings`, { method: 'POST', headers: { 'x-key': KEY }, body: JSON.stringify(batch(clock.t, [{ at: clock.t - MIN, kind: 'open', on: true }, { at: clock.t, kind: 'off', on: false }])) }); assert.equal(r.status, 200); await r.text();
  assert.equal(a.busy(), true); assert.deepEqual(a.view().filed, []); release(); await a.filing.nudge(); assert.deepEqual(a.view().filed.map((f) => f.name), ['Cuts.csv']); assert.deepEqual(names, ['Who Took Light, Test home']);
});
test('a quick request still counts as someone being here', async (t) => { const s = await start(t); assert.equal(s.busy(), false); await s.get(); await new Promise((ok) => setTimeout(ok, 50)); s.clock.t += 1500; assert.equal(s.busy(), true); s.clock.t += 1000; assert.equal(s.busy(), false); });
test('the list of cuts keeps one from weeks ago', async (t) => {
  const sent = [], data = mkdtempSync(join(tmpdir(), 'wtl-')), clock = { t: Date.now() - 30 * 86_400_000 }; writeFileSync(join(data, 'key'), KEY); writeFileSync(join(data, 'home.json'), JSON.stringify(home));
  const a = makeServer({ data, now: () => clock.t, log() {}, filing: { find: async () => 'http://box', client: () => ({ folder: async () => '1', find: async () => null, create: async (_, name, body) => { sent.push(body); return { id: '7', sha1: 'x' }; } }) } }); t.after(() => a.store.close());
  a.store.save(batch(clock.t, [{ at: clock.t - 3 * MIN, kind: 'open', on: true }, { at: clock.t - 2 * MIN, kind: 'off', on: false }, { at: clock.t - MIN, kind: 'on', on: true }]), clock.t); clock.t += 30 * 86_400_000; await a.filing.nudge(); assert.match(sent[0], /1\.0,exact/); assert.equal(a.view().cuts.length, 0, 'the page still shows one week');
});
test('the first answer carries the words, the scripts and permission to run exactly those scripts', async (t) => {
  const s = await start(t), r = await fetch(s.url), html = await r.text(), policy = r.headers.get('content-security-policy'), { createHash } = await import('node:crypto');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]); assert.equal(scripts.length, 3);
  for (const x of scripts) assert.ok(policy.includes(`'sha256-${createHash('sha256').update(x).digest('base64')}'`)); assert.ok(!/script-src[^;]*unsafe/.test(policy));
  assert.match(html, /No readings yet\./); assert.match(html, /Waiting for the first one/); assert.ok(!/<!--(phrase|since|len|heard|place|scripts)-->/.test(html));
});
