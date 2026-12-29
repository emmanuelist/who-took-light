// Decides what belongs in Box and keeps it there. A file is sent once, and again only if the record behind it changed:
// then it goes up as a new version of the same file. Box keeps its own dates, which this agent cannot change.
import { boxClient, findBox, sha1 } from './box.mjs';
import { cuts, tally, HOLD } from './record.mjs';

export const FOLDER = 'Who Took Light';
const MIN = 60_000, iso = (t) => new Date(t).toISOString();
const span = (ms) => { const m = Math.round(ms / MIN), h = Math.floor(m / 60); return [h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' '); };
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replaceAll('"', '""')}"` : (v ?? ''))).join(',')).join('\r\n')}\r\n`;

/** Every file the record calls for right now, as { name, body }. The same record always gives the same bytes. */
export function papers({ home, list, readings, days, now }) {
  const at = new Intl.DateTimeFormat('en-GB', { timeZone: home.tz, dateStyle: 'medium', timeStyle: 'medium', hourCycle: 'h23' }), said = (t) => at.format(t), out = [];
  const all = cuts(list, now);
  if (all.length) out.push({ name: 'Cuts.csv', body: csv([['Power went off', 'Seen at the time', 'Came back', 'Seen at the time', 'Minutes without', 'Exact or at least'], ...all.map((c) => [said(c.from), c.startSeen ? 'yes' : 'no', c.to ? said(c.to) : 'still off', c.to ? (c.endSeen ? 'yes' : 'no') : '', c.to ? (c.ms / MIN).toFixed(1) : '', c.to ? (c.atLeast ? 'at least' : 'exact') : ''])]) });
  for (const d of days) {
    if (now < d.to + HOLD) continue; // give the last minutes of the day time to arrive
    const mine = readings.filter((r) => r.at >= d.from && r.at < d.to); if (!mine.length) continue;
    const raw = csv([['Time (UTC)', 'Reading', 'Power', 'Reached the agent (UTC)'], ...mine.map((r) => [iso(r.at), r.kind, r.on === null ? 'not watching' : r.on ? 'on' : 'off', iso(r.got)])]);
    const t = tally(list, d.from, d.to), off = all.filter((c) => c.from < d.to && (c.to ?? now) > d.from);
    const sheet = [`${home.place}, ${d.date} (${home.tz})`, '', `Power on:      ${span(t.on)}`, `Power off:     ${span(t.off)}`, `Not recorded:  ${span(t.gap)}`, ...(home.promise ? [`Promised:      ${home.promise} h`] : []), '', off.length ? 'Cuts that touched this day:' : 'No cuts recorded this day.',
      ...off.map((c) => `- ${c.startSeen ? '' : 'already off at '}${said(c.from)} to ${c.to && c.to <= d.to ? `${said(c.to)}${c.endSeen ? '' : ' (last seen off)'}` : 'past the end of the day'}`), '',
      'Power on and off are only counted while a device in a wall socket at home was watching. Everything else is "not recorded".', '', `Readings behind this page: ${d.date} readings.csv, ${mine.length} rows`, `SHA-1 of that file: ${sha1(raw)}`, ''].join('\n');
    out.push({ name: `${d.date} readings.csv`, body: raw }, { name: `${d.date} day sheet.txt`, body: sheet });
  }
  return out;
}

/** `gather` returns the papers. `store` remembers what was filed. One run at a time; trouble backs off, never throws. */
export function makeFiling({ gather, store, folder: into = FOLDER, every = 0, find = findBox, client = boxClient, now = Date.now, log = console.log }) {
  let running = null, waitUntil = 0, misses = 0, trouble = null, base = null, last = '';
  async function run() {
    base ??= await find(); if (!base) { waitUntil = now() + 5 * MIN; trouble = 'not connected'; return; }
    const wanted = gather().filter((p) => store.filed(p.name)?.sha1 !== sha1(p.body)); trouble = null; if (!wanted.length) return;
    const box = client(base);
    const send = async (p) => {
      let folder = store.remember('box-folder'); if (!folder) { folder = await box.folder(into); store.remember('box-folder', folder); }
      const known = store.filed(p.name)?.file ?? (await box.find(folder, p.name, 'file'))?.id;
      return known ? box.replace(known, p.name, p.body) : box.create(folder, p.name, p.body);
    };
    for (const p of wanted) {
      let done; try { done = await send(p); } catch (e) {
        if (e.status !== 404 && e.status !== 409) throw e; // 404: someone moved or binned it in Box. 409: it is there after all. Look again, once.
        store.forget(p.name); if (e.status === 404) store.remember('box-folder', null); done = await send(p);
      }
      const n = store.file(p.name, done.id, done.sha1, p.body.length, now()); log(`filed ${p.name}, version ${n.version}`);
    }
  }
  return {
    /** Safe to call often. */
    nudge(force = false) {
      if (running || (!force && now() < waitUntil)) return running;
      running = run().then(() => { misses = 0; last = ''; if (!trouble) waitUntil = now() + every; }, (e) => { misses++; trouble = e.message; if (e.status === 401 || e.status === 403 || e.status === 404) base = null; waitUntil = now() + (e.retryMs ?? Math.min(30 * MIN, 2 ** misses * 15_000)); if (e.message !== last) log('filing:', e.message); last = e.message; }).finally(() => { running = null; });
      return running;
    },
    busy: () => running !== null,
    status: () => ({ trouble, retryAt: trouble && waitUntil > now() ? waitUntil : null }),
  };
}
