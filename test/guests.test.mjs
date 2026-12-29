import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../agent/server.mjs';
import { makeGuests } from '../agent/guests.mjs';
import { makeAlarm } from '../agent/alarm.mjs';
import { HOLD } from '../agent/record.mjs';
const KEY = 'a-test-key-long-enough-to-use', MIN = 60_000, HOUR = 60 * MIN, home = { place: 'Test home', tz: 'Africa/Lagos', promise: 12, words: { on: 'Up NEPA!', off: 'Off', lang: 'en' } };
async function start(t, clock = { t: Date.now() }, data = mkdtempSync(join(tmpdir(), 'wtl-'))) {
  writeFileSync(join(data, 'key'), KEY); writeFileSync(join(data, 'home.json'), JSON.stringify(home)); const a = makeServer({ data, now: () => clock.t, log() {} }); await new Promise((ok) => a.server.listen(0, '127.0.0.1', ok)); let shut = false; const stop = () => { if (shut) return; shut = true; a.server.closeAllConnections(); a.server.close(); a.guests.close(); a.store.close(); }; t.after(stop);
  const url = `http://127.0.0.1:${a.server.address().port}`, call = async (path, o = {}) => { const r = await fetch(url + path, o); return { status: r.status, text: await r.text() }; };
  return { ...a, data, clock, stop, call, files: () => readdirSync(join(data, 'guests')), add: async (tz = 'Asia/Tokyo') => JSON.parse((await call('/api/guests', { method: 'POST', headers: { 'x-from': 'plug' }, body: JSON.stringify({ tz }) })).text), send: (key, readings) => call('/api/readings', { method: 'POST', headers: { 'x-key': key }, body: JSON.stringify({ session: 'page-one', sent: clock.t, readings }) }), record: async (id = '') => { const r = await call(`/api/record${id && `/${id}`}`); return { status: r.status, ...JSON.parse(r.text) }; } };
}
test('a visitor and the real home never touch each other\u2019s record', async (t) => {
  const s = await start(t), g = await s.add(), b = await s.add('Not/AZone'); assert.notEqual(g.id, b.id); assert.equal((await s.send(g.key, [{ at: s.clock.t, kind: 'open', on: false }])).status, 200);
  const mine = await s.record(g.id); assert.equal(mine.state, 'off'); assert.equal(mine.home.tz, 'Asia/Tokyo'); assert.equal(mine.guest.ends, s.clock.t + 24 * HOUR); assert.equal((await s.record()).state, 'never'); assert.equal((await s.record(b.id)).state, 'never'); assert.equal((await s.record(b.id)).home.tz, 'UTC');
  await s.send(KEY, [{ at: s.clock.t, kind: 'open', on: true }]); assert.equal((await s.record()).state, 'on'); assert.equal((await s.record(g.id)).state, 'off');
});
test('the watch link shows the record and never the key', async (t) => { const s = await start(t), g = await s.add(); const page = await s.call(`/at/${g.id}`); assert.equal(page.status, 200); for (const x of [page.text, (await s.call(`/api/record/${g.id}`)).text]) assert.ok(!x.includes(g.key)); assert.ok(page.text.includes('A visitor')); assert.equal((await s.send(g.id, [{ at: s.clock.t, kind: 'open', on: true }])).status, 403, 'the public link cannot write'); });
test('a day later everything is gone, on disk too', async (t) => {
  const s = await start(t), g = await s.add(); await s.send(g.key, [{ at: s.clock.t, kind: 'open', on: true }]); assert.ok(s.files().length); s.clock.t += 24 * HOUR;
  assert.equal((await s.record(g.id)).status, 410); assert.equal((await s.send(g.key, [{ at: s.clock.t, kind: 'on' }])).status, 403); const page = await s.call(`/at/${g.id}`); assert.equal(page.status, 410); assert.ok(page.text.includes('This record has ended.')); await s.record(); assert.deepEqual(s.files(), []);
});
test('the visitor can delete it at once, and nobody else can', async (t) => { const s = await start(t), g = await s.add(), del = (key) => s.call('/api/guests', { method: 'DELETE', headers: { 'x-key': key } }); await s.send(g.key, [{ at: s.clock.t, kind: 'open', on: true }]); await del(g.id); assert.equal((await s.record(g.id)).status, 200); await del(KEY); assert.equal((await s.call('/api/record')).status, 200); await del(g.key); assert.equal((await s.record(g.id)).status, 410); assert.deepEqual(s.files(), []); });
test('only the page can ask for a link, and readings from before it are refused', async (t) => { const s = await start(t); assert.equal((await s.call('/api/guests', { method: 'POST', body: '{"tz":"UTC"}' })).status, 400); assert.equal((await s.call('/api/guests', { method: 'POST', headers: { 'x-from': 'plug' }, body: 'x'.repeat(900) }).catch(() => ({ status: 400 }))).status, 400); const g = await s.add(); assert.equal((await s.send(g.key, [{ at: s.clock.t - HOUR, kind: 'open', on: false }])).status, 400); });
test('a restart keeps visitors\u2019 records', async (t) => { const s = await start(t), g = await s.add(); await s.send(g.key, [{ at: s.clock.t, kind: 'open', on: true }]); s.stop(); const again = await start(t, s.clock, s.data); assert.equal((await again.record(g.id)).state, 'on'); });
test('it never watches more than it can, and makes room only from the long silent', () => {
  const clock = { t: 1.8e12 }, g = makeGuests({ dir: mkdtempSync(join(tmpdir(), 'wtl-')), now: () => clock.t, max: 2 }), put = (id) => g.byId(id).store.save({ session: 'page-one', sent: clock.t, readings: [{ at: clock.t, kind: 'open', on: true }] }, clock.t);
  const a = g.add('UTC'), b = g.add('UTC'); put(a.id); put(b.id); assert.equal(g.add('UTC'), null, 'both are in use'); clock.t += 50 * MIN; put(b.id); clock.t += 20 * MIN; const c = g.add('UTC'); assert.ok(c); assert.equal(g.byId(a.id), null); assert.ok(g.byId(b.id)); clock.t += 11 * MIN; g.sweep(); assert.equal(g.byId(c.id), null, 'a link nobody used is dropped'); g.close();
});
test('the alarm is set for whoever is overdue first, and only they are marked as noticed by silence', async (t) => {
  const s = await start(t), g = await s.add(); await s.send(g.key, [{ at: s.clock.t, kind: 'open', on: true }]); const first = s.clock.t + HOLD + 1000; s.clock.t += MIN; await s.send(KEY, [{ at: s.clock.t, kind: 'open', on: true }]); assert.equal(s.due(), first);
  s.clock.t = first; s.ring(true); const v = await s.record(g.id); assert.equal(v.state, 'quiet'); assert.equal(v.notices[0].woke, 1); const h = await s.record(); assert.equal(h.state, 'on'); assert.deepEqual(h.notices.map((n) => n.woke), [0]); assert.equal(s.due(), first + MIN);
});
test('it says silence woke it only if it slept right up to that moment', async () => {
  const run = async (visitorAt) => { let t = 0, at = 160_000, busy = false; const rang = [], a = makeAlarm({ due: () => at, busy: () => busy, hold: () => false, now: () => t, onRing: (w) => { rang.push(w); at = null; }, sleep: async (ms) => { t += visitorAt ? visitorAt - t : ms; } }); for (let i = 0; i < 400 && !rang.length; i++) { await a.step(); busy = !!visitorAt && t >= visitorAt && t < 159_000; t += 1000; } return rang; };
  assert.deepEqual(await run(0), [true]); assert.deepEqual(await run(60_000), [false], 'a visitor had already woken it');
});
