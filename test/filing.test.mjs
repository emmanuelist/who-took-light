import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boxClient, findBox, PATHS } from '../agent/box.mjs';
import { makeFiling, papers, FOLDER } from '../agent/filing.mjs';
import { openStore } from '../agent/store.mjs';
import { stretches, week } from '../agent/record.mjs';
const MIN = 60_000, HOUR = 60 * MIN, tz = 'Africa/Lagos', T = Date.UTC(2026, 11, 28, 23), sha = (b) => createHash('sha1').update(b).digest('hex'); // midnight in Lagos

/** A stand-in for the gateway that follows Box's published rules: attributes first, names unique, no deleting. */
async function box(t) {
  const items = new Map(), s = { items, calls: [], fail: null, connected: true, next: 100 };
  const server = http.createServer(async (q, r) => {
    const parts = []; for await (const d of q) parts.push(d); const raw = Buffer.concat(parts), { pathname: p, searchParams } = new URL(q.url, 'http://x'), send = (c, b, h = {}) => { r.writeHead(c, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(b)); };
    if (p === '/list') return send(200, { connections: s.connected ? [{ provider: 'box', gateway_base_url: `http://127.0.0.1:${server.address().port}/box/` }] : [] });
    s.calls.push(`${q.method} ${p}`); if (s.fail) { const f = s.fail(q.method, p); if (f) return send(...f); }
    let m; const live = (id) => id === '0' || items.has(id), named = (parent, name) => [...items.values()].find((i) => i.parent === parent && i.name.toLowerCase() === name.toLowerCase());
    if (q.method === 'GET' && (m = p.match(/^\/box\/2\.0\/folders\/(\d+)\/items$/))) { if (!live(m[1])) return send(404, { code: 'not_found' }); const all = [...items.values()].filter((i) => i.parent === m[1]), o = +searchParams.get('offset'), l = +searchParams.get('limit'); return send(200, { entries: all.slice(o, o + l).map(({ id, type, name, sha1 }) => ({ id, type, name, sha1 })) }); }
    if (p === '/box/2.0/folders') { const b = JSON.parse(raw); if (named(b.parent.id, b.name)) return send(409, { code: 'item_name_in_use' }); const f = { id: String(s.next++), type: 'folder', name: b.name, parent: b.parent.id }; items.set(f.id, f); return send(201, f); }
    if ((m = p.match(/^\/box\/upload\/files(?:\/(\d+))?\/content$/))) {
      const form = await new Response(raw, { headers: { 'content-type': q.headers['content-type'] } }).formData(), keys = [...form.keys()]; if (keys[0] !== 'attributes') return send(400, { code: 'metadata_after_file_contents' });
      const a = JSON.parse(form.get('attributes')), body = Buffer.from(await form.get('file').arrayBuffer()); let f;
      if (m[1]) { f = items.get(m[1]); if (!f) return send(404, { code: 'not_found' }); f.versions.push(body); } else { if (!live(a.parent.id)) return send(404, { code: 'not_found' }); if (named(a.parent.id, a.name)) return send(409, { code: 'item_name_in_use' }); f = { id: String(s.next++), type: 'file', name: a.name, parent: a.parent.id, versions: [body] }; items.set(f.id, f); }
      f.sha1 = sha(body); return send(m[1] ? 200 : 201, { total_count: 1, entries: [{ id: f.id, sha1: f.sha1 }] });
    }
    send(403, { code: 'endpoint_not_allowed' });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); t.after(() => { server.closeAllConnections(); server.close(); }); s.list = `http://127.0.0.1:${server.address().port}/list`; s.files = () => [...items.values()].filter((i) => i.type === 'file'); return s;
}
const setup = (s, gather) => { const clock = { t: T + 30 * HOUR }, store = openStore(join(mkdtempSync(join(tmpdir(), 'wtl-')), 'r.db')); return { clock, store, filing: makeFiling({ gather, store, find: () => findBox(s.list), now: () => clock.t, log() {} }) }; };
const day = (more = [{ at: T + 24 * HOUR + MIN, kind: 'beat', on: true }]) => { const rs = [{ at: T, kind: 'open', on: true }, ...Array.from({ length: 1439 }, (_, i) => ({ at: T + (i + 1) * MIN, kind: i === 599 ? 'off' : i === 659 ? 'on' : 'beat', on: i < 599 || i >= 659 })), ...more].map((r) => ({ session: 'a', got: r.at + 900, ...r })), now = T + 25 * HOUR, list = stretches(rs, now); return { home: { place: 'Test home', tz, promise: 12 }, list, readings: rs, days: week(list, now, tz), now }; };

test('a finished day becomes a sheet, its readings and the list of cuts', () => {
  const p = papers(day()); assert.deepEqual(p.map((x) => x.name), ['Cuts.csv', '2026-12-29 readings.csv', '2026-12-29 day sheet.txt']); const [c, raw, sheet] = p.map((x) => x.body);
  assert.match(c, /60\.0,exact/); assert.equal(raw.trim().split('\r\n').length, 1441); assert.match(sheet, /Power off: +1 h\n/); assert.ok(sheet.includes(sha(raw)), 'the sheet names the exact readings file behind it');
  assert.deepEqual(papers(day()), p, 'the same record gives the same files');
});
test('an unfinished day is not filed, and a day nobody watched is not invented', () => { const d = day(); assert.deepEqual(papers({ ...d, now: T + 24 * HOUR }).map((x) => x.name), ['Cuts.csv']); assert.deepEqual(papers({ ...d, list: [], readings: [] }), []); });
test('an ongoing cut does not make a new version every minute', () => { const rs = [{ at: T, kind: 'open', on: true }, { at: T + MIN, kind: 'off', on: false }].map((r) => ({ ...r, session: 'a', got: r.at })), at = (n) => papers({ home: { place: 'x', tz }, list: stretches(rs, n), readings: rs, days: [], now: n })[0].body; assert.equal(at(T + 2 * MIN), at(T + 50 * MIN)); assert.match(at(T + 2 * MIN), /still off/); });
test('each file is sent once, then only when it changes, as a new version', async (t) => {
  const s = await box(t); let body = 'one'; const { filing, store } = setup(s, () => [{ name: 'Cuts.csv', body }]); await filing.nudge(); await filing.nudge(); assert.equal(s.calls.filter((c) => c.includes('/upload/')).length, 1);
  body = 'two'; await filing.nudge(); const [f] = s.files(); assert.equal(s.files().length, 1); assert.deepEqual(f.versions.map(String), ['one', 'two']); assert.equal(store.filings(5)[0].version, 2); assert.equal([...s.items.values()].find((i) => i.type === 'folder').name, FOLDER);
});
test('not connected: nothing is claimed, and it looks again later', async (t) => { const s = await box(t); s.connected = false; const { filing, store, clock } = setup(s, () => [{ name: 'a', body: 'x' }]); await filing.nudge(); assert.equal(filing.status().trouble, 'not connected'); assert.deepEqual(store.filings(5), []); s.connected = true; assert.equal(filing.nudge(), null, 'waits its turn'); clock.t += 6 * MIN; await filing.nudge(); assert.equal(store.filings(5).length, 1); });
test('Box is down or busy: it backs off and then catches up', async (t) => { const s = await box(t), { filing, store, clock } = setup(s, () => [{ name: 'a', body: 'x' }]); s.fail = () => [429, { code: 'rate_limit_exceeded' }, { 'retry-after': '40' }]; await filing.nudge(); assert.match(filing.status().trouble, /429/); assert.equal(filing.nudge(), null); s.fail = null; clock.t += 41_000; await filing.nudge(); assert.equal(filing.status().trouble, null); assert.equal(store.filings(5).length, 1); });
test('a crash after sending does not leave a second copy', async (t) => { const s = await box(t), a = setup(s, () => [{ name: 'Cuts.csv', body: 'one' }]); await a.filing.nudge(); const b = setup(s, () => [{ name: 'Cuts.csv', body: 'one' }]); await b.filing.nudge(); assert.equal(s.files().length, 1); });
test('someone binned the folder in Box: it is made again', async (t) => { const s = await box(t); let body = 'one'; const { filing } = setup(s, () => [{ name: 'a', body }]); await filing.nudge(); s.items.clear(); body = 'two'; await filing.nudge(); assert.equal(filing.status().trouble, null); assert.deepEqual(s.files().map((f) => String(f.versions.at(-1))), ['two']); });
test('a finished day is never replaced: a correction goes in beside it, once', async (t) => {
  const s = await box(t); let body = 'one'; const gather = () => [{ name: '2026-12-29 day sheet.txt', body, keep: true }], { filing, store } = setup(s, gather); await filing.nudge(); body = 'two'; await filing.nudge(); await filing.nudge(); body = 'three'; await filing.nudge();
  assert.deepEqual(s.files().map((f) => [f.name, ...f.versions.map(String)]), [['2026-12-29 day sheet.txt', 'one'], ['2026-12-29 day sheet, corrected.txt', 'two'], ['2026-12-29 day sheet, corrected 2.txt', 'three']]); assert.equal(store.filings(5)[0].version, 3);
  await setup(s, gather).filing.nudge(); assert.equal(s.files().length, 3, 'an agent that lost its memory finds the copy already there');
});
test('a day waits for the home to speak again, but not for ever', () => { const d = day([]), names = (now) => papers({ ...d, now }).length; assert.equal(names(T + 25 * HOUR), 1); assert.equal(names(T + 49 * HOUR), 3); });
test('a file that arrives changed is not counted as filed', async (t) => { const s = await box(t), { filing, store } = setup(s, () => [{ name: 'a', body: 'x' }]); s.fail = (m, p) => (p.includes('/upload/') ? [201, { entries: [{ id: '9', sha1: 'wrong' }] }] : null); await filing.nudge(); assert.match(filing.status().trouble, /different file/); assert.equal(store.filings(5).length, 0); });
test('access taken away: it says so and asks for the address again', async (t) => { const s = await box(t), { filing, clock } = setup(s, () => [{ name: 'a', body: 'x' }]); s.fail = () => [403, { code: 'forbidden' }]; await filing.nudge(); assert.match(filing.status().trouble, /403/); s.connected = false; clock.t += HOUR; await filing.nudge(); assert.equal(filing.status().trouble, 'not connected'); });
test('the client finds things past the first thousand', async (t) => { const s = await box(t); for (let i = 0; i < 1005; i++) s.items.set(String(5000 + i), { id: String(5000 + i), type: 'file', name: `f${i}`, parent: '0' }); assert.equal((await boxClient(await findBox(s.list), PATHS).find('0', 'F1004', 'file')).id, '6004'); });
