// Visitors' own plugs. Each gets a separate file for one day, then the file is deleted. No name, no address, nothing about who they are.
import { randomBytes, createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { openStore } from './store.mjs';
import { makeHome } from './home.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, ID = /^[\w-]{22}$/;
export const FULL = 'The agent is watching as many plugs as it can right now. Try again in a few minutes.';
const token = (n) => randomBytes(n).toString('base64url'), digest = (s) => createHash('sha256').update(s).digest('hex');
const zone = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string' ? tz : 'UTC'; } catch { return 'UTC'; } };

export function makeGuests({ dir, now, log = () => {}, max = 40, rows = 20_000 }) {
  mkdirSync(dir, { recursive: true });
  const all = new Map(), path = (id) => join(dir, `${id}.db`);
  const open = (id) => { const store = openStore(path(id)), m = (k) => store.remember(k), ends = Number(m('ends')), g = makeHome({ home: { place: 'A visitor\u2019s plug', tz: m('tz') ?? 'UTC', words: { on: 'Power\u2019s back.', off: 'Power\u2019s out.', lang: 'en' }, promise: null }, store, now }); return { ...g, id, key: m('key'), began: Number(m('began')), ends, view: () => ({ ...g.view(), guest: { ends } }) }; };
  const drop = (g) => { all.delete(g.id); g.store.close(); for (const end of ['', '-wal', '-shm']) rmSync(path(g.id) + end, { force: true }); };
  for (const f of readdirSync(dir)) { const id = f.replace(/\.db$/, ''); if (f.endsWith('.db') && ID.test(id)) { const g = open(id); if (g.key && g.ends) all.set(id, g); else drop(g); } }

  const heard = (g) => g.look(now()).is.heard ?? 0;
  /** Deletes every record whose day is over, and any link nobody ever used. */
  const sweep = () => { const t = now(); let n = 0; for (const g of [...all.values()]) if (t >= g.ends || (t - g.began > 10 * MIN && !g.store.count())) { drop(g); n++; } if (n) log(`deleted ${n} visitor record${n > 1 ? 's' : ''}`); };
  return {
    sweep,
    add(tz) {
      sweep(); const t = now();
      if (all.size >= max) { const [old] = [...all.values()].sort((a, b) => heard(a) - heard(b)); if (t - Math.max(old.began, heard(old)) < HOUR) return null; drop(old); } // make room only by dropping one that has long been silent
      const id = token(16), key = token(24), s = openStore(path(id)); for (const [k, v] of Object.entries({ tz: zone(tz), began: String(t), ends: String(t + DAY), key: digest(key) })) s.remember(k, v); s.close();
      const g = open(id); all.set(id, g); return { id, key, ends: g.ends };
    },
    byId: (id) => { const g = all.get(id); return g && now() < g.ends ? g : null; },
    byKey: (key) => { const h = digest(key); for (const g of all.values()) if (g.key === h && now() < g.ends) return g; return null; },
    roomIn: (g) => g.store.count() < rows,
    drop, list: () => [...all.values()], close: () => { for (const g of all.values()) g.store.close(); }, exists: (id) => existsSync(path(id)),
  };
}
