// The same five made-up days, recorded two ways. usage: npm run compare
// "Silence rule": a signal every minute, and five minutes without one means the power is off. It is simple, and right when only a cut can stop the signal.
// "This agent": the real rules in agent/record.mjs, given what the phone saw and could send later.
import { cuts, stretches } from '../agent/record.mjs';
const MIN = 60_000, T0 = Date.UTC(2026, 0, 1), DAY = 24 * 60, m = (h, min = 0) => h * 60 + min;
// Minutes of one day. dark: power really off. lost: no internet. shut: nobody has the page open.
export const DAYS = [
  { name: 'Power and internet die together for 3 h', dark: [[m(9), m(12)]], lost: [[m(9), m(12)]] },
  { name: 'Internet drops for 2 h, power stays on', lost: [[m(14), m(16)]] },
  { name: 'The phone is taken away for 3 h, power stays on', shut: [[m(10), m(13)]] },
  { name: 'Two cuts of 4 min, internet stays up', dark: [[m(8), m(8, 4)], [m(19), m(19, 4)]] },
  { name: 'A quiet day: nothing happens' },
];
const within = (list = [], t) => list.some(([a, b]) => t >= a && t < b);
const overlap = ([a, b], [c, d]) => Math.max(0, Math.min(b, d) - Math.max(a, c));
function silenceRule(day) { const heard = []; for (let t = 0; t <= DAY; t++) if (!within(day.lost, t) && !within(day.shut, t)) heard.push(t); return { said: heard.slice(1).flatMap((t, i) => (t - heard[i] > 5 ? [[heard[i], t]] : [])), blank: 0 }; }
function thisAgent(day) {
  const rs = []; let on = null; for (let t = 0; t <= DAY; t++) { const at = T0 + t * MIN, now = !within(day.dark, t); if (within(day.shut, t)) { if (on !== null) rs.push({ at, kind: 'hidden', on: null, session: 'phone' }); on = null; continue; } rs.push({ at, kind: on === null ? 'open' : now === on ? 'beat' : now ? 'on' : 'off', on: now, session: 'phone' }); on = now; }
  const end = T0 + DAY * MIN; const all = stretches(rs, end); return { said: cuts(all, end).map((c) => [(c.from - T0) / MIN, ((c.to ?? end) - T0) / MIN]), blank: all.filter((s) => s.state === 'gap').reduce((n, s) => n + (s.to - s.from) / MIN, 0) };
}
export function score(rule) {
  const sum = { invented: 0, missed: 0, wrong: 0, blank: 0 }; for (const day of DAYS) { const { said, blank } = rule(day), real = day.dark ?? []; sum.blank += blank; sum.invented += said.filter((s) => !real.some((r) => overlap(s, r))).length; sum.missed += real.filter((r) => !said.some((s) => overlap(s, r))).length; for (const s of said) sum.wrong += s[1] - s[0] - real.reduce((n, r) => n + overlap(s, r), 0); } return sum;
}
export const compare = () => ({ 'Silence rule': score(silenceRule), 'This agent': score(thisAgent) });
if (import.meta.main) {
  const all = compare(), real = DAYS.reduce((n, d) => n + (d.dark?.length ?? 0), 0); console.log(`Five made-up days with ${real} real cuts:\n${DAYS.map((d) => `  - ${d.name}`).join('\n')}\n\n${'Rule'.padEnd(16)}${'Cuts invented'.padEnd(16)}${'Cuts missed'.padEnd(14)}${'Minutes wrongly off'.padEnd(22)}Minutes left "not recorded"`);
  for (const [n, s] of Object.entries(all)) console.log(`${n.padEnd(16)}${String(s.invented).padEnd(16)}${String(s.missed).padEnd(14)}${String(s.wrong).padEnd(22)}${s.blank}`);
}
