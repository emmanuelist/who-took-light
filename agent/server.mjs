// Who Took Light: the agent. Takes readings from one home, keeps the record, and shows it.
import http from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { brotliCompressSync, constants as Z } from 'node:zlib';
import { openStore, BadBatch } from './store.mjs';
import { stretches, week } from './record.mjs';
import { makeHome } from './home.mjs';
import { makeGuests, FULL } from './guests.mjs';
import { clean, settle, byWords, compare } from './claims.mjs';
import { makeReader } from './reader.mjs';
import { makeAlarm, onSprite } from './alarm.mjs';
import { makeFiling, papers, FOLDER } from './filing.mjs';
import '../web/words.js';

const ROOT = dirname(import.meta.dirname);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png', txt: 'text/plain; charset=utf-8' };
const FILES = { '/home': 'home.html', '/home.js': 'home.js', '/plug': 'plug.html', '/plug.js': 'plug.js', '/card.png': 'card.png', '/icon.svg': 'icon.svg', '/apple-touch-icon.png': 'apple-touch-icon.png', '/favicon.ico': 'favicon.ico', '/llms.txt': 'llms.txt', '/fonts/shoulders-850.woff2': 'fonts/shoulders-850.woff2', '/fonts/alegreya-sans-500.woff2': 'fonts/alegreya-sans-500.woff2', '/fonts/alegreya-sans-800.woff2': 'fonts/alegreya-sans-800.woff2', '/': 'index.html' };
const SCRIPTS = ['words.js', 'facade.js', 'app.js']; // these travel inside the page, so the first screen needs one answer and not four
const squeeze = (b, q) => brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: q } }), takesBr = (q) => /\bbr\b/.test(q.headers['accept-encoding'] ?? '');
const digest = (s) => createHash('sha256').update(s).digest();

export function makeServer({ data, web = join(ROOT, 'web'), now = Date.now, log = console.log, filing: how = {}, reader = {} }) {
  mkdirSync(data, { recursive: true });
  const secret = readFileSync(join(data, 'key'), 'utf8').trim(); if (secret.length < 24) throw new Error('The key file is missing or too short. Make one with: openssl rand -hex 24');
  const key = digest(secret), home = JSON.parse(readFileSync(join(data, 'home.json'), 'utf8'));
  const store = openStore(join(data, 'record.db'));
  const files = new Map(Object.entries(FILES).filter(([, f]) => existsSync(join(web, f))).map(([url, f]) => { const body = readFileSync(join(web, f)), font = f.endsWith('.woff2'); return [url, { body, small: font || f.endsWith('.png') ? null : squeeze(body, 11), font, type: TYPES[f.split('.').pop()], tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 16)}"` }]; }));
  const scripts = SCRIPTS.filter((f) => existsSync(join(web, f))).map((f) => readFileSync(join(web, f), 'utf8')), inline = scripts.map((s) => `<script>${s}</script>`).join('');
  const POLICY = `default-src 'none'; script-src 'self'${scripts.map((s) => ` 'sha256-${digest(s).toString('base64')}'`).join('')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  let open = 0, touched = -Infinity;
  const onFile = !!how.find || onSprite();

  const main = makeHome({ home, store, now, log }), guests = makeGuests({ dir: join(data, 'guests'), now, log }), homes = () => [main, ...guests.list()];
  /** The soonest any home is overdue, and what to do when that moment comes. Only the homes that are overdue were noticed by silence. */
  const due = () => homes().map((h) => h.due()).reduce((a, b) => (a === null ? b : b === null ? a : Math.min(a, b)), null);
  const ring = (woke = false) => { const t = now(); for (const h of homes()) { const at = h.due(); h.notice(woke && at !== null && t >= at); } };

  // Filing reads the whole record, not only the week on show, so the list of cuts never loses an old one.
  // One folder per home: a test home can never land among a real home's papers.
  const gather = () => { const t = now(), rs = store.readings(0), list = stretches(rs, t + 1); return papers({ home, list, readings: rs, days: week(list, t, home.tz), now: t }); }, filing = makeFiling({ store, now, log, every: 55_000, folder: `${FOLDER}, ${home.place}`, ...how, gather });

  const ask = makeReader({ store, now, log, ...reader }); let reading = 0;
  /** Reads what the company said and holds it against the record. The message itself is never stored. */
  const claims = async ({ text, on }) => {
    if (typeof text !== 'string' || text.trim().length < 10) throw new BadBatch('Paste the message first'); if (text.length > 3000) throw new BadBatch('That is too long. Paste only the part about the power'); if (typeof on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(on) || !(Math.abs(Date.parse(on) - now()) < 60 * 86_400_000)) throw new BadBatch('Check the day you got the message');
    const said = clean(text), day = on.split('-').map(Number), a = await ask(said), found = settle(a ? a.claims : byWords(said), said, day, home.tz), t = now();
    return { how: a ? 'model' : 'words', model: a?.model ?? null, checks: compare(found, store.readings(t - 60 * 86_400_000), t, home.tz) };
  };

  // The first screen arrives with the record already in it: no spinner, and it still says something without scripts.
  const safe = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const front = (html, v = main.view(), host = '') => { if (/^[\w.-]+(:\d+)?$/.test(host)) html = html.replace('<!--card-->', `<meta property="og:title" content="Who Took Light"><meta property="og:description" content="When the power goes, your router goes with it. This agent lives somewhere else, so it still notices."><meta property="og:type" content="website"><meta property="og:url" content="https://${host}/"><meta property="og:image" content="https://${host}/card.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="An apartment block at night. One window, the current hour, is lit by a candle."><meta name="twitter:card" content="summary_large_image">`);
    const w = Words.tell(v), h = v && Words.hour(v), was = v ? v.days.findIndex((d) => d.on + d.off > 0) : -1, past = was < 0 ? 0 : 6 - was, put = { phrase: w.phrase, since: w.since, len: w.len, heard: w.heard, place: v?.home.place ?? '', last: Words.last(v)?.text ?? '' };
    for (const [k, t] of Object.entries(put)) html = html.replace(`<!--${k}-->`, () => safe(t)); if (v) html = html.replace('id="g"', `id="g" style="--tn:${Math.floor(h / 6) + 1};--tw:${Math.floor(h / 12) + 1};--past:${past};--any:${past ? 1 : 0};--all:${past > 5 ? 1 : 0}"`); // the building's own height, before it is built
    if (v) html = html.replace('href="/icon.svg"', () => `href="${Words.iconUrl(v.state === 'on' || v.state === 'off' ? v.state : 'gap')}"`);
    if (put.last) html = html.replace('id="last" type="button" hidden', 'id="last" type="button"');
    html = html.replace('<!--table-->', () => (v?.cuts.length ? `<table><thead><tr><th>Power went off</th><th>Came back</th><th>Time without</th></tr></thead><tbody>${Words.rows(v).map((x) => `<tr>${x.map((y) => `<td>${safe(y)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>No cuts recorded.</p>'));
    return html.replace('id="first">null<', () => `id="first">${JSON.stringify(v ?? { gone: true }).replace(/</g, '\\u003c')}<`).replace('<!--scripts-->', () => inline);
  };
  const send = (q, r, code, type, text) => { const br = text.length > 1000 && takesBr(q), out = br ? squeeze(text, 4) : Buffer.from(text); r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', vary: 'accept-encoding', 'content-length': out.length, ...(br && { 'content-encoding': 'br' }) }); r.end(q.method === 'HEAD' ? undefined : out); };
  const json = (r, code, body) => send(r.req, r, code, 'application/json; charset=utf-8', JSON.stringify(body));
  const read = (q, max) => new Promise((ok, no) => { let n = 0; const parts = []; q.on('data', (d) => { n += d.length; if (n > max) { no(new BadBatch('Too much at once')); q.destroy(); } else parts.push(d); }); q.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); q.on('error', no); });

  const server = http.createServer(async (q, r) => {
    open++; r.on('close', () => { open--; touched = now(); });
    r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer'); r.setHeader('x-frame-options', 'DENY');
    r.setHeader('content-security-policy', POLICY);
    try {
      const { pathname } = new URL(q.url, 'http://x');
      if (pathname === '/api/readings') {
        if (q.method !== 'POST') return json(r, 405, { error: 'Send readings with POST' });
        const given = String(q.headers['x-key'] ?? ''), who = timingSafeEqual(digest(given), key) ? main : guests.byKey(given); if (!who) return json(r, 403, { error: 'This link is missing its key' });
        if (who !== main && !guests.roomIn(who)) return json(r, 429, { error: 'This plug has sent as much as one day can hold' });
        let body; try { body = JSON.parse(await read(q, 200_000)); } catch (e) { if (e instanceof BadBatch) throw e; throw new BadBatch('Not readable'); }
        const fresh = who.store.save(body, now(), who.began); who.notice(); if (who === main && onFile) filing.nudge(); const { is } = who.look(now());
        return json(r, 200, { saved: fresh, heard: is.heard, state: is.state });
      }
      if (pathname === '/api/guests' && q.method === 'POST') {
        // Only this page may ask: a form or script on another site can't send this header without permission.
        if (q.headers['x-from'] !== 'plug') return json(r, 400, { error: 'Start from the page' });
        let tz; try { ({ tz } = JSON.parse(await read(q, 500))); } catch { throw new BadBatch('Not readable'); }
        const g = guests.add(tz); return g ? json(r, 201, g) : json(r, 503, { error: FULL });
      }
      if (pathname === '/api/claims' && q.method === 'POST') {
        if (q.headers['x-from'] !== 'letter') return json(r, 400, { error: 'Start from the page' });
        let body; try { body = JSON.parse(await read(q, 20_000)); } catch (e) { if (e instanceof BadBatch) throw e; throw new BadBatch('Not readable'); }
        if (reading >= 3) return json(r, 503, { error: 'The agent is reading other messages. Try again in a minute.' });
        reading++; try { return json(r, 200, await claims(body ?? {})); } finally { reading--; }
      }
      if (pathname === '/api/guests' && q.method === 'DELETE') { const g = guests.byKey(String(q.headers['x-key'] ?? '')); if (g) guests.drop(g); return json(r, 200, { deleted: true }); }
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(r, 405, { error: 'Not allowed' });
      const at = pathname.match(/^\/(at|api\/record)\/([\w-]{22})$/);
      if (at) {
        const g = guests.byId(at[2]); r.setHeader('x-robots-tag', 'noindex');
        if (at[1] === 'at') { const f = files.get('/'); return send(q, r, g ? 200 : 410, f.type, front(f.body.toString('utf8'), g?.view() ?? null)); }
        return g ? json(r, 200, g.view()) : json(r, 410, { error: 'This record has ended', gone: true });
      }
      if (pathname === '/api/record') { guests.sweep(); if (onFile) filing.nudge(); return json(r, 200, main.view()); } // the quarter-hourly look-in lands here, so a silent home still gets filed
      if (pathname === '/cuts.csv') return send(q, r, 200, 'text/plain; charset=utf-8', gather().find((p) => p.name === 'Cuts.csv')?.body ?? 'No cuts recorded.\n');
      const f = files.get(pathname); if (!f) return json(r, 404, { error: 'Nothing here' });
      if (pathname === '/') return send(q, r, 200, f.type, front(f.body.toString('utf8'), main.view(), q.headers.host));
      r.setHeader('etag', f.tag); r.setHeader('cache-control', f.font ? 'public, max-age=31536000, immutable' : 'no-cache'); r.setHeader('vary', 'accept-encoding'); if (pathname === '/home' || pathname === '/plug') r.setHeader('x-robots-tag', 'noindex');
      if (q.headers['if-none-match'] === f.tag) { r.writeHead(304); return r.end(); }
      const br = f.small && takesBr(q), out = br ? f.small : f.body; if (br) r.setHeader('content-encoding', 'br');
      r.writeHead(200, { 'content-type': f.type, 'content-length': out.length }); r.end(q.method === 'HEAD' ? undefined : out);
    } catch (e) { if (r.headersSent) return r.destroy(); if (e instanceof BadBatch) return json(r, 400, { error: e.message }); console.error('request failed:', e); json(r, 500, { error: 'Something broke on our side. Your readings are still on the device.' }); }
  });
  // The alarm looks once a second, so a request that came and went in between still has to count.
  return { server, store, view: main.view, notice: main.notice, due, ring, guests, filing, busy: () => open > 0 || filing.busy() || now() - touched < 2000 };
}

if (import.meta.main) {
  const data = process.env.DATA_DIR ?? join(ROOT, 'data'), a = makeServer({ data });
  a.server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => console.log('watching'));
  if (onSprite()) makeAlarm({ due: a.due, busy: a.busy, onRing: a.ring, hold: () => existsSync(join(data, 'stay-awake')) }).start();
  else setInterval(() => { a.ring(); a.guests.sweep(); }, 5000);
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { a.server.close(); a.guests.close(); a.store.close(); process.exit(0); });
}
