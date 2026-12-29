// The record: turns readings from the home device into honest stretches of time.
// Three states only. "on" and "off" mean we were watching. "gap" means we were not, whatever the reason.
// Nothing in here guesses: a start or an end that nobody saw is marked as not seen.

/** A device reports about once a minute. Longer than this without a word and we were not watching. */
export const HOLD = 150_000;
const HOUR = 3_600_000;

/**
 * Two pages can be open at once and disagree. The newest page wins from the moment it opens.
 * @param {{at:number, on:boolean|null, session:string}[]} readings
 */
export function newestPage(readings) {
  const sorted = [...readings].sort((a, b) => a.at - b.at);
  const opened = new Map();
  for (const r of sorted) if (!opened.has(r.session)) opened.set(r.session, r.at);
  const order = [...opened].sort((a, b) => a[1] - b[1]);
  const until = new Map(order.map(([s], i) => [s, order[i + 1]?.[1] ?? Infinity]));
  return sorted.filter((r) => r.at < until.get(r.session));
}

/**
 * @param {{at:number, on:boolean|null, session:string, kind?:string}[]} readings
 * @param {number} now
 * @returns {{from:number, to:number, state:'on'|'off'|'gap', startSeen:boolean, endSeen:boolean, silent?:boolean}[]}
 */
export function stretches(readings, now) {
  const rs = newestPage(readings).filter((r) => r.at <= now);
  const out = [];
  const push = (from, to, state, sharp, silent) => {
    if (to <= from) return;
    const prev = out.at(-1);
    if (prev && prev.state === state && prev.to === from && !!prev.silent === !!silent) { prev.to = to; return; }
    // A change is only seen when both sides were watched and the device reported the moment itself.
    const seen = !!prev && prev.to === from && prev.state !== 'gap' && state !== 'gap' && sharp;
    if (prev) prev.endSeen = seen;
    out.push({ from, to, state, startSeen: seen, endSeen: false, ...(silent && { silent: true }) });
  };
  rs.forEach((r, i) => {
    const next = rs[i + 1], end = next ? next.at : now, sharp = r.kind === 'on' || r.kind === 'off';
    if (r.on === null) return push(r.at, end, 'gap', false);
    const state = r.on ? 'on' : 'off';
    if (end - r.at <= HOLD) return push(r.at, end, state, sharp);
    // Silence. Until somebody speaks again, a home that went quiet with its power off is still off.
    if (!next && !r.on) return push(r.at, end, 'off', sharp);
    // The reading itself still happened, so keep its moment, then stop claiming to know.
    push(r.at, r.at + 1, state, sharp);
    push(r.at + 1, end, 'gap', false, !next);
  });
  return out;
}

/** Every stretch without power, oldest first. `atLeast` is true when either end went unseen. */
export function cuts(list, now) {
  return list.filter((s) => s.state === 'off').map((s) => {
    const ongoing = s.to >= now;
    return { from: s.from, to: ongoing ? null : s.to, ms: s.to - s.from, startSeen: s.startSeen, endSeen: s.endSeen, atLeast: !s.startSeen || (!ongoing && !s.endSeen) };
  });
}

/** Time in each state between two moments. Anything outside the record counts as a gap. */
export function tally(list, from, to) {
  const t = { on: 0, off: 0, gap: 0 };
  for (const s of list) t[s.state] += Math.max(0, Math.min(to, s.to) - Math.max(from, s.from));
  t.gap = Math.max(0, to - from) - t.on - t.off;
  return t;
}

const wall = new Map();
const parts = (ms, tz) => {
  if (!wall.has(tz)) wall.set(tz, new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  return Object.fromEntries(wall.get(tz).formatToParts(ms).map((p) => [p.type, +p.value]));
};
/** The moment a wall clock in that place shows this hour. */
export function atWall(y, m, d, h, tz) {
  const want = Date.UTC(y, m - 1, d, h);
  let t = want;
  for (let i = 0; i < 2; i++) { const p = parts(t, tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); }
  return t;
}

/** Seven days of hours, oldest first, ending with today, on the home's own clock. */
export function week(list, now, tz) {
  const p = parts(now, tz);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(Date.UTC(p.year, p.month - 1, p.day - 6 + i)), y = day.getUTCFullYear(), m = day.getUTCMonth() + 1, d = day.getUTCDate();
    const edge = Array.from({ length: 25 }, (_, h) => atWall(y, m, d, h, tz));
    const hours = Array.from({ length: 24 }, (_, h) => {
      if (edge[h] > now) return { state: 'later' };
      const t = tally(list, edge[h], Math.min(edge[h + 1], now)), min = (x) => Math.round(x / 60_000);
      const state = t.gap > t.on + t.off ? 'gap' : t.on >= t.off ? 'on' : 'off';
      return { state, on: min(t.on), off: min(t.off), gap: min(t.gap) };
    });
    const total = tally(list, edge[0], Math.min(edge[24], now));
    return { from: edge[0], to: edge[24], date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, full: edge[24] <= now, hours, on: total.on, off: total.off, gap: total.gap };
  });
}

/** What to say right now. `quiet` means we have not heard from the home, so we do not know. `left` means the device itself said it was no longer watching. */
export function present(list, readings, now) {
  const last = list.at(-1), word = newestPage(readings).filter((r) => r.at <= now).at(-1), heard = word?.at ?? null;
  if (!last) return { state: 'never', since: null, sinceSeen: false, heard };
  const silent = heard !== null && now - heard > HOLD;
  const state = last.state === 'gap' ? 'quiet' : last.state;
  return { state, since: last.from, sinceSeen: last.startSeen, heard, silent, before: state === 'quiet' ? (list.at(-2)?.state ?? null) : null, left: state === 'quiet' && word.on === null };
}
export { HOUR };
