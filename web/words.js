// The words, worked out in one place: the agent writes them into the page it sends, and the page keeps them true from then on.
globalThis.Words = (() => {
  const MIN = 60_000, HOUR = 60 * MIN, made = new Map();
  const fmt = (tz, opts) => { const k = tz + JSON.stringify(opts); if (!made.has(k)) { if (made.size > 200) made.clear(); made.set(k, new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts })); } return made.get(k); };
  const span = (ms) => { const m = Math.round(ms / MIN), H = Math.floor(m / 60); return ms <= 0 ? '0\u00a0min' : m < 1 ? 'under a minute' : [H && `${H}\u00a0h`, (m % 60 || !H) && `${m % 60}\u00a0min`].filter(Boolean).join(' '); };
  // "At least" only ever rounds down.
  const took = (c) => (!c.atLeast ? span(c.ms) : `at least ${c.ms < MIN ? `${Math.max(1, Math.floor(c.ms / 1000))}\u00a0sec` : span(Math.floor(c.ms / MIN) * MIN)}`);
  // Times are always the home's own clock.
  const clock = (R, t) => fmt(R.home.tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t), day = (R, t) => fmt(R.home.tz, { dateStyle: 'short' }).format(t), weekday = (R, t) => fmt(R.home.tz, { weekday: 'short' }).format(t);
  const when = (R, t) => (day(R, t) === day(R, R.now) ? clock(R, t) : `${weekday(R, t)} ${clock(R, t)}`), hour = (R) => Number(clock(R, R.now).slice(0, 2));
  /** What the first screen says about a record. `visitor` when it's somebody else's plug, null when the record has ended. */
  function tell(R, visitor = !!R?.guest) {
    const say = (phrase, since, len, heard, lang = 'en') => ({ phrase, since, len, heard, lang });
    if (!R) return say('This record has ended.', 'A visitor\u2019s plug is kept for one day at most', '', 'Then every reading is deleted. Nothing from it is left.');
    const ELSEWHERE = visitor ? 'A visitor\u2019s own device reports to this agent.' : 'An old phone in a wall socket at home reports to this agent.', w = R.home.words, long = span(R.now - R.since);
    if (R.state === 'never') return say('No readings yet.', 'Waiting for the first one', '', ELSEWHERE);
    if (R.state === 'quiet' && R.left && R.before) return say(`Power last seen ${R.before}.`, `At ${when(R, R.heard)}`, `${span(R.now - R.heard)} ago`, `Then the ${visitor ? 'device' : 'phone'}\u2019s page was closed or hidden. We don\u2019t guess what happened since.`);
    if (R.state === 'quiet') return say(visitor ? 'This plug went quiet.' : 'Home went quiet.', `Last heard at ${when(R, R.heard)}`, `${span(R.now - R.heard)} ago`, 'It could be the power, the internet or the phone. We don\u2019t guess.');
    if (R.state === 'off') return say(w.off, `${R.sinceSeen ? 'Power off since' : 'Power was already off at'} ${when(R, R.since)}`, long, R.silent ? `${visitor ? 'This plug' : 'Home'} has been silent since ${when(R, R.heard)}. Nobody has said the power is back.` : ELSEWHERE, w.lang);
    const c = R.cuts[0], just = c?.to === R.since && c; return say(just ? w.on : 'Power\u2019s on.', just ? `Power back at ${when(R, R.since)}` : `On since at least ${when(R, R.since)}`, just ? `Off for ${took(just)}` : long, ELSEWHERE, just ? w.lang : 'en');
  }
  return { MIN, HOUR, fmt, span, took, clock, weekday, when, hour, tell };
})();
