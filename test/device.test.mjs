// The device page's own code, run with a pretend browser, because a reading lost here is lost for good.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = readFileSync(new URL('../web/home.js', import.meta.url), 'utf8'), tick = () => new Promise((r) => setImmediate(r));
function device(more = {}) {
  const store = new Map([['key', 'k'.repeat(48)]]), el = { textContent: '', style: {} }, calls = []; let open = 0, most = 0;
  const box = vm.createContext({ console, crypto, AbortSignal, Date, JSON, Math, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, document: { getElementById: () => el, addEventListener() {}, visibilityState: 'visible', hidden: false, title: '', body: { dataset: {}, toggleAttribute() {} } }, navigator: { getBattery: async () => ({ charging: true, level: 0.5, addEventListener() {} }), wakeLock: { request: async () => {} } }, location: { hash: '' }, history: { replaceState() {} }, setInterval() {}, setTimeout() {},
    fetch: (_, o) => new Promise((ok) => { open++; most = Math.max(most, open); calls.push({ readings: JSON.parse(o.body).readings, answer: (status = 200) => { open--; ok({ status, ok: status < 400, json: async () => ({}) }); } }); }), ...more });
  vm.runInContext(code, box); return { calls, most: () => most, run: (s) => vm.runInContext(s, box) };
}
test('readings made while another is being sent are neither lost nor sent side by side', async () => {
  const d = device(); await tick(); d.run("add('on')"); d.run("add('off')"); d.run("add('on')"); const got = [];
  for (let i = 0; i < 6; i++) { for (const c of d.calls.splice(0)) { got.push(...c.readings.map((r) => r.kind)); c.answer(); } await tick(); await tick(); }
  assert.deepEqual(got, ['on', 'off', 'on']); assert.equal(d.most(), 1); assert.equal(d.run('queue.length'), 0);
});
test('a refused send keeps every reading for later', async () => { const d = device(); await tick(); d.run("add('on')"); d.run("add('off')"); d.calls.shift().answer(500); await tick(); await tick(); assert.equal(d.run('queue.length'), 2); });
test('a visitor who comes back says so in the same breath as having been away', async () => {
  const d = device({ GUEST: { id: 'x', key: 'k'.repeat(48) }, over: false, sendResult() {} }); await tick(); d.run("add('hidden')"); d.run('send()'); await tick(); assert.equal(d.calls.length, 0, 'being away is not sent on its own');
  d.run("add('open')"); await tick(); assert.deepEqual(d.calls[0].readings.map((r) => r.kind), ['hidden', 'open']);
});
