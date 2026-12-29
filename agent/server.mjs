// Who Took Light: the agent. Takes readings from one home, keeps the record, and shows it.
import http from 'node:http';
import { timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { brotliCompressSync, constants as Z } from 'node:zlib';
import { openStore, BadBatch } from './store.mjs';
import { stretches, cuts, week, present, HOLD } from './record.mjs';
import { makeAlarm, onSprite } from './alarm.mjs';
import { makeFiling, papers, FOLDER } from './filing.mjs';

const ROOT = dirname(import.meta.dirname), DAY = 86_400_000;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png' };
const FILES = { '/home': 'home.html', '/home.js': 'home.js', '/fonts/shoulders.woff2': 'fonts/shoulders.woff2', '/fonts/alegreya-sans-500.woff2': 'fonts/alegreya-sans-500.woff2', '/fonts/alegreya-sans-800.woff2': 'fonts/alegreya-sans-800.woff2', '/': 'index.html', '/app.js': 'app.js', '/facade.js': 'facade.js' };
const squeeze = (b, q) => brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: q } }), takesBr = (q) => /\bbr\b/.test(q.headers['accept-encoding'] ?? '');
const digest = (s) => createHash('sha256').update(s).digest();

export function makeServer({ data, web = join(ROOT, 'web'), now = Date.now, log = console.log, filing: how = {} }) {
  mkdirSync(data, { recursive: true });
  const secret = readFileSync(join(data, 'key'), 'utf8').trim(); if (secret.length < 24) throw new Error('The key file is missing or too short. Make one with: openssl rand -hex 24');
  const key = digest(secret), home = JSON.parse(readFileSync(join(data, 'home.json'), 'utf8'));
  const store = openStore(join(data, 'record.db'));
  const files = new Map(Object.entries(FILES).filter(([, f]) => existsSync(join(web, f))).map(([url, f]) => { const body = readFileSync(join(web, f)), font = f.endsWith('.woff2'); return [url, { body, small: font ? null : squeeze(body, 11), font, type: TYPES[f.split('.').pop()], tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 16)}"` }]; }));
  let open = 0, touched = -Infinity;
  const onFile = !!how.find || onSprite();

  // One millisecond ahead, so a reading from this very instant already counts.
  const look = (t) => { const rs = store.readings(t - 8 * DAY), list = stretches(rs, t + 1); return { rs, list, is: present(list, rs, t) }; };
  /** Writes down a change of state the first time the agent becomes aware of it. */
  const notice = (woke = false) => { const t = now(), { is } = look(t); if (is.state === 'never') return null; const last = store.lastNotice(); if (last?.state === is.state) return null; const n = store.notice(t, is.state, is.since, woke); log(`noticed ${is.state}${woke ? ', woken by silence' : ''}`); return n; };
  /** When the next reading is overdue. Null once the silence has been noticed: nothing more to wait for. */
  const due = () => { const t = now(), { is } = look(t); if (is.heard === null) return null; const at = is.heard + HOLD + 1000; if (t < at) return at; const last = store.lastNotice(); return last?.state === is.state ? null : at; };

  // Filing reads the whole record, not only the week on show, so the list of cuts never loses an old one.
  // One folder per home: a test home can never land among a real home's papers.
  const filing = makeFiling({ store, now, log, every: 55_000, folder: `${FOLDER}, ${home.place}`, ...how, gather: () => { const t = now(), rs = store.readings(0), list = stretches(rs, t + 1); return papers({ home, list, readings: rs, days: week(list, t, home.tz), now: t }); } });

  const view = () => { const t = now(), { list, is } = look(t); return { home: { place: home.place, tz: home.tz, words: home.words, promise: home.promise ?? null }, now: t, ...is, days: week(list, t, home.tz), cuts: cuts(list, t).filter((c) => c.to === null || t - c.to < 7 * DAY).reverse(), notices: store.notices(12), filed: store.filings(6) }; };

  // The first screen arrives with the record already in it: no spinner, and it still says something without scripts.
  const safe = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const front = (html) => { const v = view(), says = { on: v.cuts[0]?.to === v.since ? home.words.on : 'Power\u2019s on.', off: home.words.off, quiet: 'Home went quiet.', never: 'No readings yet.' }[v.state]; return html.replace('<!--phrase-->', () => safe(says)).replace('id="first">null<', () => `id="first">${JSON.stringify(v).replace(/</g, '\\u003c')}<`); };
  const send = (q, r, code, type, text) => { const br = text.length > 1000 && takesBr(q), out = br ? squeeze(text, 4) : Buffer.from(text); r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', vary: 'accept-encoding', 'content-length': out.length, ...(br && { 'content-encoding': 'br' }) }); r.end(q.method === 'HEAD' ? undefined : out); };
  const json = (r, code, body) => send(r.req, r, code, 'application/json; charset=utf-8', JSON.stringify(body));
  const read = (q, max) => new Promise((ok, no) => { let n = 0; const parts = []; q.on('data', (d) => { n += d.length; if (n > max) { no(new BadBatch('Too much at once')); q.destroy(); } else parts.push(d); }); q.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); q.on('error', no); });

  const server = http.createServer(async (q, r) => {
    open++; r.on('close', () => { open--; touched = now(); });
    r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer'); r.setHeader('x-frame-options', 'DENY');
    r.setHeader('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    try {
      const { pathname } = new URL(q.url, 'http://x');
      if (pathname === '/api/readings') {
        if (q.method !== 'POST') return json(r, 405, { error: 'Send readings with POST' });
        const given = q.headers['x-key']; if (typeof given !== 'string' || !timingSafeEqual(digest(given), key)) return json(r, 403, { error: 'This link is missing its key' });
        let body; try { body = JSON.parse(await read(q, 200_000)); } catch (e) { if (e instanceof BadBatch) throw e; throw new BadBatch('Not readable'); }
        const fresh = store.save(body, now()); notice(); if (onFile) filing.nudge(); const { is } = look(now());
        return json(r, 200, { saved: fresh, heard: is.heard, state: is.state });
      }
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(r, 405, { error: 'Not allowed' });
      if (pathname === '/api/record') { if (onFile) filing.nudge(); return json(r, 200, view()); } // the quarter-hourly look-in lands here, so a silent home still gets filed
      const f = files.get(pathname); if (!f) return json(r, 404, { error: 'Nothing here' });
      if (pathname === '/') return send(q, r, 200, f.type, front(f.body.toString('utf8')));
      r.setHeader('etag', f.tag); r.setHeader('cache-control', f.font ? 'public, max-age=31536000, immutable' : 'no-cache'); r.setHeader('vary', 'accept-encoding'); if (pathname === '/home') r.setHeader('x-robots-tag', 'noindex');
      if (q.headers['if-none-match'] === f.tag) { r.writeHead(304); return r.end(); }
      const br = f.small && takesBr(q), out = br ? f.small : f.body; if (br) r.setHeader('content-encoding', 'br');
      r.writeHead(200, { 'content-type': f.type, 'content-length': out.length }); r.end(q.method === 'HEAD' ? undefined : out);
    } catch (e) { if (r.headersSent) return r.destroy(); if (e instanceof BadBatch) return json(r, 400, { error: e.message }); console.error('request failed:', e); json(r, 500, { error: 'Something broke on our side. Your readings are still on the device.' }); }
  });
  // The alarm looks once a second, so a request that came and went in between still has to count.
  return { server, store, view, notice, due, filing, busy: () => open > 0 || filing.busy() || now() - touched < 2000 };
}

if (import.meta.main) {
  const data = process.env.DATA_DIR ?? join(ROOT, 'data'), a = makeServer({ data });
  a.server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0', () => console.log('watching'));
  if (onSprite()) makeAlarm({ due: a.due, busy: a.busy, onRing: a.notice, hold: () => existsSync(join(data, 'stay-awake')) }).start();
  else setInterval(() => a.notice(), 5000);
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { a.server.close(); a.store.close(); process.exit(0); });
}
