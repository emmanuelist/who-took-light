// Runs on the old phone or laptop at home. Reads the charger, keeps every reading until the agent has it.
// A visitor's own device uses it too, through plug.js, which sets GUEST.
const guest = typeof GUEST === 'undefined' ? undefined : GUEST;
const $ = (id) => document.getElementById(id), MINUTE = 60_000, QUEUE = guest ? `readings:${guest.id}` : 'readings', KEY = 'key';
const saved = (k, fall) => { try { return localStorage.getItem(k) ?? fall; } catch { return fall; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage is full or blocked: memory still works */ } };
if (guest === undefined && location.hash.length > 1) { keep(KEY, location.hash.slice(1)); history.replaceState(null, '', '/home'); }
const key = guest === undefined ? saved(KEY, '') : guest?.key ?? '', session = crypto.randomUUID();
let queue = []; try { queue = JSON.parse(saved(QUEUE, '[]')); } catch { queue = []; }
let battery = null, last = null, shownAt = 0, sending = false, sentAt = 0, trouble = '';
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const say = (h, power) => { if (guest !== undefined && over) return; $('says').textContent = h; document.body.dataset.power = power; document.title = `${h} \u00b7 Who Took Light`; };
function status() { if (guest !== undefined && over) return; document.body.toggleAttribute('data-trouble', !!trouble); $('sent').textContent = trouble || (sentAt ? `Last heard by the agent at ${clock(sentAt)}` : 'Not sent yet'); if (queue.length > 1) $('sent').textContent += `. ${queue.length} readings saved here, waiting to send.`; }
// Three weeks of minutes is far more than any outage; past that, drop routine beats before real changes.
function store() { if (queue.length > 30_000) { const i = queue.findIndex((r) => r.kind === 'beat'); queue.splice(Math.max(0, i), 1); } keep(QUEUE, JSON.stringify(queue)); }
// No two readings share a moment, so the agent always knows which came first.
let stamp = 0; const tick = () => { const t = Date.now(); stamp = t > stamp || stamp - t > 1000 ? t : stamp + 1; return stamp; };
function add(kind) { queue.push({ session, at: tick(), kind, on: kind === 'hidden' ? null : battery.charging, level: battery.level }); store(); send(); }
async function send() {
  // A visitor who leaves the page just goes silent. The reading that says so waits, and goes with the first one after they return.
  if (sending || !queue.length || (guest && (over || document.hidden || queue.at(-1).on === null))) return;
  sending = true;
  try {
    while (queue.length) {
      const who = queue[0].session, batch = []; for (const r of queue) { if (r.session !== who || batch.length === 400) break; batch.push(r); }
      const res = await fetch('/api/readings', { method: 'POST', keepalive: batch.length < 50, headers: { 'content-type': 'application/json', 'x-key': key }, body: JSON.stringify({ session: who, sent: Date.now(), readings: batch.map(({ session: _, ...r }) => r) }), signal: AbortSignal.timeout(20_000) });
      if (res.status === 403 && guest) { finish('Your day is over', 'Your readings have been deleted.'); break; }
      if (res.status === 403) { trouble = 'This link is missing its key. Open the full link again.'; break; }
      if (res.status === 400) { const { error } = await res.json(); if (batch.length > 1 || error === 'Too much at once') { trouble = `The agent refused a batch: ${error}`; break; } }
      else if (!res.ok) throw new Error(String(res.status));
      queue.splice(0, batch.length); store(); trouble = ''; if (res.ok) sentAt = Date.now();
    }
  } catch { trouble = 'Can\u2019t reach the agent. Readings are kept here and sent later'; }
  sending = false; status(); if (guest) sendResult(!trouble, sentAt);
}
// Chrome stops updating the charger while a page is hidden, so nothing is trusted for the first moments back.
function look() {
  if (document.visibilityState !== 'visible' || Date.now() - shownAt < 1500) return;
  if (last === null) add('open'); else if (battery.charging !== last) add(battery.charging ? 'on' : 'off');
  last = battery.charging; say(last ? 'Power on' : 'Power off', last ? 'on' : 'off'); status();
}
async function wake() { try { await navigator.wakeLock.request('screen'); } catch { if (!guest) $('tip').textContent = 'This device may let its screen sleep. Set the screen timeout as long as it goes, and turn off battery saver.'; } }
(async () => {
  if (!navigator.getBattery) { say('Wrong browser', 'wait'); $('sent').textContent = 'Open this link in Chrome, Edge or Samsung Internet. Other browsers can\u2019t see the charger.'; return; }
  if (guest === null) return;
  if (!key) { say('Missing key', 'wait'); $('sent').textContent = 'Open the full link you were given for this home.'; return; }
  battery = await navigator.getBattery(); shownAt = Date.now(); wake(); battery.addEventListener('chargingchange', look);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { shownAt = Date.now(); last = null; wake(); setTimeout(look, 1600); } else if (last !== null) { last = null; add('hidden'); } });
  setTimeout(look, 1600);
  setInterval(() => { look(); if (last !== null && document.visibilityState === 'visible') add('beat'); }, MINUTE); setInterval(send, 15_000);
  if (guest) return;
  let n = 0; setInterval(() => { n++; $('box').style.translate = `${(n * 7) % 24}px ${(n * 11) % 48 - 24}px`; }, 5 * MINUTE); // spare the screen
})();
