// The words, worked out in one place: the agent writes them into the page it sends, and the page keeps them true from then on.
globalThis.Words = (() => {
  const MIN = 60_000, HOUR = 60 * MIN, made = new Map();
  const fmt = (tz, opts) => { const k = tz + JSON.stringify(opts); if (!made.has(k)) { if (made.size > 200) made.clear(); made.set(k, new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...opts })); } return made.get(k); };
  const span = (ms) => { const m = Math.round(ms / MIN), H = Math.floor(m / 60); return ms <= 0 ? '0\u00a0min' : m < 1 ? 'under a minute' : [H && `${H}\u00a0h`, (m % 60 || !H) && `${m % 60}\u00a0min`].filter(Boolean).join(' '); };
  // "At least" only ever rounds down.
  const took = (c) => (!c.atLeast ? span(c.ms) : `at least ${c.ms < MIN ? `${Math.max(1, Math.floor(c.ms / 1000))}\u00a0sec` : span(Math.floor(c.ms / MIN) * MIN)}`);
  // Times are always the home's own clock.
  const clock = (R, t) => fmt(R.home.tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t), day = (R, t) => fmt(R.home.tz, { dateStyle: 'short' }).format(t), weekday = (R, t) => fmt(R.home.tz, { weekday: 'short' }).format(t);
  const when = (R, t) => (day(R, t) === day(R, R.now) ? clock(R, t) : `${R.now - t < 6 * 24 * HOUR ? weekday(R, t) : fmt(R.home.tz, { day: 'numeric', month: 'short' }).format(t)} ${clock(R, t)}`), hour = (R) => Number(clock(R, R.now).slice(0, 2));
  const ago = (ms) => (ms < 48 * HOUR ? `${span(ms)} ago` : `${Math.floor(ms / (24 * HOUR))} days ago`);
  /** What the first screen says about a record. `visitor` when it's somebody else's plug, null when the record has ended. */
  function tell(R, visitor = !!R?.guest) {
    const say = (phrase, since, len, heard, lang = 'en') => ({ phrase, since, len, heard, lang });
    if (!R) return say('This record has ended.', 'A visitor\u2019s plug is kept for one day at most', '', 'Then every reading is deleted. Nothing from it is left.');
    const ELSEWHERE = visitor ? 'A visitor\u2019s own device reports to this agent.' : 'An old phone in a wall socket at home reports to this agent.', w = R.home.words, long = span(R.now - R.since);
    if (R.state === 'never') return say('No readings yet.', 'Waiting for the first one', '', ELSEWHERE);
    if (R.state === 'quiet' && R.left && R.before) return say(visitor ? `Power last seen ${R.before}.` : 'Power goes. Agent stays.', visitor ? `At ${when(R, R.heard)}` : `Power last seen ${R.before} at ${when(R, R.heard)}`, ago(R.now - R.heard), `${visitor ? 'A visitor\u2019s own device' : 'An old phone in a wall socket'} reports to this agent. Its page is closed now, so we don\u2019t guess.`);
    if (R.state === 'quiet') return say(visitor ? 'This plug went quiet.' : 'Home went quiet.', `Last heard at ${when(R, R.heard)}`, ago(R.now - R.heard), `${visitor ? 'A visitor\u2019s own device' : 'An old phone in a wall socket at home'} stopped reporting. Power, internet or the ${visitor ? 'device' : 'phone'}? We don\u2019t guess.`);
    if (R.state === 'off') return say(w.off, `${R.sinceSeen ? 'Power off since' : 'Power was already off at'} ${when(R, R.since)}`, long, R.silent ? `${visitor ? 'This plug' : 'Home'} has been silent since ${when(R, R.heard)}. Nobody has said the power is back.` : ELSEWHERE, w.lang);
    const c = R.cuts[0], just = c?.to === R.since && c; return say(just ? w.on : 'Power\u2019s on.', just ? `Power back at ${when(R, R.since)}` : `On since at least ${when(R, R.since)}`, just ? `Off for ${took(just)}` : long, ELSEWHERE, just ? w.lang : 'en');
  }
  /** The latest cut of a minute or more, for when nothing is happening now. It is always told as past. */
  function last(R) {
    if (!R || (R.state !== 'quiet' && R.state !== 'on')) return null; const cut = R.cuts.find((c) => c.to !== null && c.ms >= MIN); if (!cut || (R.state === 'on' && cut.to === R.since)) return null;
    return { cut, text: `Last cut: off ${cut.startSeen ? 'at' : 'by'} ${when(R, cut.from)}, for ${took(cut)}` };
  }
  /** The cuts as rows of plain text, for a page with no scripts. */
  const rows = (R) => R.cuts.map((c) => [`${c.startSeen ? '' : 'By '}${when(R, c.from)}`, c.to === null ? 'Still off' : c.endSeen ? when(R, c.to) : `Not known, last seen off ${when(R, c.to)}`, took(c)]);
  /** The mark: one window. A candle when the power is off, a lit room when it's on, a shutter when nobody is watching. */
  const ROOM = { off: '<path fill="#2b1507" d="M8 5h16v22H8z"/><path fill="#f3dfb2" d="M13 18h6v9h-6z"/><path fill="#ff9d2e" d="M16 6.500c3 3.500 4.200 5.300 4.200 7.300a4.200 4.200 0 0 1-8.400 0c0-2 1.200-3.800 4.200-7.300z"/><path fill="#fff1c4" d="M16 11c1.300 1.600 1.900 2.500 1.900 3.500a1.900 1.900 0 0 1-3.800 0c0-1 .6-1.900 1.900-3.500z"/>', on: '<path fill="#ffb53d" d="M8 5h16v22H8z"/><path fill="#ffe0a0" d="M8 5h16v7H8z"/><path stroke="#5a3410" stroke-width="1.800" d="M16 5v22M8 13h16"/>', gap: '<path fill="#24393f" d="M8 5h16v22H8z"/><path stroke="#93a8ab" stroke-width="2.200" d="M8 8.500h16M8 13h16M8 17.500h16M8 22h16"/>' };
  const icon = (state = 'off') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#08161d"/>${ROOM[state] ?? ROOM.gap}<path fill="none" stroke="#f7ecd4" stroke-width="2.600" d="M8 5h16v22H8z"/></svg>`, iconUrl = (state) => `data:image/svg+xml,${encodeURIComponent(icon(state))}`;
  return { icon, iconUrl, last, rows, MIN, HOUR, fmt, span, took, clock, weekday, when, hour, tell };
})();
