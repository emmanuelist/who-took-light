// Readings and what the agent noticed, in one SQLite file on the Sprite's own disk.
import { DatabaseSync } from 'node:sqlite';
const KINDS = new Set(['open', 'on', 'off', 'beat', 'hidden']);
const DAY = 86_400_000;

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS readings (session TEXT NOT NULL, said INTEGER NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, got INTEGER NOT NULL, power INTEGER, level REAL, PRIMARY KEY (session, said, kind)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS readings_at ON readings (at);
    CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, state TEXT NOT NULL, since INTEGER, woke INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS filings (name TEXT PRIMARY KEY, file TEXT, sha1 TEXT, size INTEGER, at INTEGER, version INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS memory (name TEXT PRIMARY KEY, value TEXT NOT NULL);`);
  const add = db.prepare('INSERT OR IGNORE INTO readings (session, said, kind, at, got, power, level) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const since = db.prepare('SELECT at, kind, power, session, got FROM readings WHERE at >= ? ORDER BY at');
  const lastNotice = db.prepare('SELECT * FROM notices ORDER BY id DESC LIMIT 1'), addNotice = db.prepare('INSERT INTO notices (at, state, since, woke) VALUES (?, ?, ?, ?) RETURNING *');
  return {
    /** Saves a batch all or nothing. Sending the same reading twice is harmless. Returns how many were new. */
    save(batch, got, from = 0) {
      const rows = check(batch, got); if (rows.some((r) => r.at < from)) throw new BadBatch('Reading is from before this link was made');
      db.exec('BEGIN IMMEDIATE');
      try { let fresh = 0; for (const r of rows) fresh += Number(add.run(r.session, r.said, r.kind, r.at, got, r.power, r.level).changes); db.exec('COMMIT'); return fresh; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    readings: (from) => since.all(from).map((r) => ({ at: r.at, kind: r.kind, session: r.session, got: r.got, on: r.power === null ? null : r.power === 1 })),
    count: () => db.prepare('SELECT count(*) AS n FROM readings').get().n,
    lastNotice: () => lastNotice.get() ?? null,
    notice: (at, state, from, woke) => addNotice.get(at, state, from, woke ? 1 : 0),
    notices: (n) => db.prepare('SELECT at, state, since, woke FROM notices ORDER BY id DESC LIMIT ?').all(n),
    /** What Box holds, by name. */
    filed: (name) => db.prepare('SELECT * FROM filings WHERE name = ?').get(name) ?? null,
    file: (name, id, hash, size, at) => db.prepare('INSERT INTO filings (name, file, sha1, size, at, version) VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT (name) DO UPDATE SET file = excluded.file, sha1 = excluded.sha1, size = excluded.size, at = excluded.at, version = version + 1 RETURNING *').get(name, id, hash, size, at),
    forget: (name) => { db.prepare('UPDATE filings SET file = NULL WHERE name = ?').run(name); },
    filings: (n) => db.prepare('SELECT name, at, version FROM filings WHERE file IS NOT NULL ORDER BY at DESC, name LIMIT ?').all(n),
    remember(name, value) { if (value === undefined) return db.prepare('SELECT value FROM memory WHERE name = ?').get(name)?.value ?? null; if (value === null) db.prepare('DELETE FROM memory WHERE name = ?').run(name); else db.prepare('INSERT INTO memory (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value').run(name, value); return value; },
    close: () => db.close(),
  };
}

export class BadBatch extends Error {}
/** The home device's clock can be wrong. If it is more than half a minute out, shift its times by the difference. */
export function check(batch, got) {
  const bad = (why) => { throw new BadBatch(why); };
  if (!batch || typeof batch !== 'object') bad('Not a batch of readings');
  const { session, sent, readings } = batch;
  if (typeof session !== 'string' || !/^[\w-]{8,64}$/.test(session)) bad('Missing page id');
  if (!Number.isFinite(sent)) bad('Missing send time');
  if (!Array.isArray(readings) || !readings.length || readings.length > 500) bad('Send 1 to 500 readings');
  const shift = Math.abs(got - sent) > 30_000 ? got - sent : 0;
  const rows = readings.map((r) => {
    if (!r || !Number.isSafeInteger(r.at) || !KINDS.has(r.kind)) bad('Unknown reading');
    const on = r.kind === 'on' ? true : r.kind === 'off' ? false : r.kind === 'hidden' ? null : r.on;
    if (r.kind !== 'hidden' && typeof on !== 'boolean') bad('A reading needs power on or off');
    const at = Math.min(got, r.at + shift);
    if (at < got - 30 * DAY) bad('Reading is too old');
    return { session, said: r.at, kind: r.kind, at, power: on === null ? null : on ? 1 : 0, level: typeof r.level === 'number' && r.level >= 0 && r.level <= 1 ? r.level : null };
  });
  // A clock that runs a little fast can put several readings on the same moment. Keep them in the order they happened.
  for (let i = rows.length - 2; i >= 0; i--) if (rows[i].said < rows[i + 1].said && rows[i].at >= rows[i + 1].at) rows[i].at = rows[i + 1].at - 1;
  return rows;
}
