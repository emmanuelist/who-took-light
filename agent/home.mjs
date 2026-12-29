// One home and its record: what is true now, what the agent has noticed, and when the next reading is overdue.
import { stretches, cuts, week, present, HOLD } from './record.mjs';
const DAY = 86_400_000;

export function makeHome({ home, store, now, log = () => {} }) {
  // A week is enough while the home reports. After a longer silence, the old record still says when it was last heard.
  // One millisecond ahead, so a reading from this very instant already counts.
  const look = (t) => { const near = store.readings(t - 8 * DAY), rs = near.length ? near : store.readings(0), list = stretches(rs, t + 1); return { rs, list, is: present(list, rs, t) }; };
  /** What there is to notice. Going silent during a cut is news too, even though the power still counts as off. */
  const news = (is) => (is.state === 'off' && is.silent ? 'quiet-off' : is.state);
  /** Writes down a change of state the first time the agent becomes aware of it. */
  const notice = (woke = false) => { const t = now(), { is } = look(t); if (is.state === 'never') return null; const last = store.lastNotice(); if (last?.state === news(is)) return null; const n = store.notice(t, news(is), is.since, woke); log(`noticed ${news(is)}${woke ? ', woken by silence' : ''}`); return n; };
  /** When the next reading is overdue. Null once the silence has been noticed: nothing more to wait for. */
  const due = () => { const t = now(), { is } = look(t); if (is.heard === null) return null; const at = is.heard + HOLD + 1000; if (t < at) return at; const last = store.lastNotice(); return last?.state === news(is) ? null : at; };
  const view = () => { const t = now(), { list, is } = look(t); return { home: { place: home.place, tz: home.tz, words: home.words, promise: home.promise ?? null, box: /^https:\/\/([a-z0-9-]+\.)?box\.com\/s\/[a-z0-9]+$/i.test(home.box) ? home.box : null }, now: t, ...is, days: week(list, t, home.tz), cuts: cuts(list, t).filter((c) => c.to === null || t - c.to < 7 * DAY).reverse(), notices: store.notices(12), filed: store.filings(6) }; };
  return { home, store, look, notice, due, view };
}
