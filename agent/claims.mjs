// What the electricity company said, held against the record.
// An AI model may only point at words in their message, and must quote them exactly. This file turns quoted words into a time
// and compares it with the record. A quote that isn't in the message is thrown away, so a model can't invent a claim.
import { atWall, cuts, stretches, present, HOLD } from './record.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, NEAR = 5 * MIN, REACH = 3 * HOUR;
export const KINDS = ['went_off', 'came_back', 'expected_back', 'planned_from', 'planned_to', 'cause'];
const flat = (s) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim();

/** Takes out what we can recognise as personal before anything leaves the Sprite: emails, links, greetings by name, phone and account numbers. */
export function clean(text) {
  return text.replace(/\S+@\S+\.\S+/g, '[email]').replace(/https?:\/\/\S+/gi, '[link]').replace(/^(\s*(?:dear|hello|hi)\s+)(?!(?:valued |esteemed )?customers?\b)[^,\n!.]{1,60}/gim, '$1customer')
    .replace(/\+?\d[\d \-]{4,}\d/g, (n) => { const d = n.replace(/\D/g, '').length; return /^\d{4}-\d{2}-\d{2}$/.test(n.trim()) || (/[ -]/.test(n) ? d < 9 : d < 6) ? n : '[number]'; }).trim();
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** Every clock time written in a piece of text. `half` means it could be morning or evening. */
export function clockTimes(s) {
  const out = [], re = /\b(\d{1,2})[:.](\d{2})\s*(a\.?m\b\.?|p\.?m\b\.?)?|\b(\d{1,2})\s*(a\.?m\b\.?|p\.?m\b\.?)|\b([01]\d|2[0-3])([0-5]\d)\s*(?:hrs?|hours)\b|\b(noon|midday|midnight)\b/gi;
  for (const m of s.matchAll(re)) {
    if (m[8]) { out.push({ h: m[8].toLowerCase() === 'midnight' ? 0 : 12, m: 0, midnight: m[8].toLowerCase() === 'midnight' }); continue; }
    let h = Number(m[1] ?? m[4] ?? m[6]); const min = Number(m[2] ?? m[7] ?? 0), ap = (m[3] ?? m[5])?.[0].toLowerCase(); if (min > 59 || h > 23 || (ap && (h < 1 || h > 12))) continue;
    if (ap) h = (h % 12) + (ap === 'p' ? 12 : 0); out.push({ h, m: min, half: !ap && !m[6] && h >= 1 && h <= 12 && !/^0/.test(m[1]) });
  }
  return out;
}
/** The days a piece of text names, as [y, m, d]. `said` is the day the message arrived. */
export function namedDays(s, said) {
  const t = flat(s), shift = (n) => { const d = new Date(Date.UTC(said[0], said[1] - 1, said[2] + n)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }, out = [], names = MONTHS.join('|');
  const year = (m, d, y) => { if (y) return [Number(y), m, d]; const near = [said[0] - 1, said[0], said[0] + 1].map((x) => [x, m, d]).sort((a, b) => Math.abs(Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(said[0], said[1] - 1, said[2])) - Math.abs(Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(said[0], said[1] - 1, said[2]))); return near[0]; };
  const span = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|\u2013|to|and|&)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(${names})`)) ?? t.match(new RegExp(`\\b(${names})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|\u2013|to|and|&)\\s*(\\d{1,2})\\b(?!\\s*[:.ap]|\\d)`));
  if (span) { const [a, b, c] = span.slice(1), mo = MONTHS.indexOf(/\d/.test(a) ? c : a) + 1; return (/\d/.test(a) ? [a, b] : [b, c]).map((d) => year(mo, +d)); }
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push([+m[1], +m[2], +m[3]]);
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${names})[a-z]*\\.?,?(?:\\s+(\\d{4}))?`, 'g'))) out.push(year(MONTHS.indexOf(m[2]) + 1, +m[1], m[3]));
  if (!out.length) for (const m of t.matchAll(new RegExp(`\\b(${names})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'g'))) out.push(year(MONTHS.indexOf(m[1]) + 1, +m[2], m[3]));
  if (!out.length && /\b(today|tonight|this (morning|afternoon|evening))\b/.test(t)) out.push(shift(0)); if (!out.length && /\b(yesterday|last night)\b/.test(t)) out.push(shift(-1)); if (!out.length && /\btomorrow\b/.test(t)) out.push(shift(1));
  if (!out.length) { const m = t.match(/\b(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/); if (m) { const today = new Date(Date.UTC(said[0], said[1] - 1, said[2])).getUTCDay(); out.push(shift(-((today - DAYS.indexOf(m[1]) + 7) % 7))); } }
  return out;
}

// "Restored by 2:15pm" is true of any earlier moment, so it must not be argued with as if it said "at".
const BY = /\b(?:by|before|no later than)\s+(?:about\s+|around\s+|approximately\s+)?(?:noon|midday|midnight|\d{1,2}[:.]\d{2}|\d{1,2}\s*[ap]\.?m|\d{4}\s*h)/;
// "An outage in your area" is the cut itself, not a reason for it.
const BARE = /\b(?:an?|the|this|your|our|my|in|of|to|on|due|because|caused|by|current|ongoing|temporary|sudden|electricity|electrical|electric|power|light|supply|service|outages?|cuts?|blackouts?|interruptions?|interrupted|loss|area|areas|location|neighbou?rhood)\b/gi;
/** Keeps only quotes that really are in the message, and works out the time each one gives. */
export function settle(found, text, said, tz) {
  const body = flat(text), style24 = clockTimes(text).some((c) => c.h > 12 && !c.half) && !/\d\s*[ap]\.?m\b/i.test(text), whole = namedDays(text, said), out = [], seen = new Set();
  for (const f of Array.isArray(found) ? found : []) {
    if (!f || !KINDS.includes(f.what) || typeof f.quote !== 'string') continue; const q = flat(f.quote); if (q.length < 3 || !body.includes(q) || seen.has(f.what) || (f.what === 'cause' && !/[\p{L}\d]/u.test(q.replace(BARE, '')))) continue; seen.add(f.what);
    const c = { what: f.what, quote: f.quote.trim().slice(0, 240), at: null, why: null };
    if (f.what !== 'cause') {
      const times = clockTimes(f.quote), days = namedDays(f.quote, said), t = times[0], i = body.indexOf(q); c.by = BY.test(body.slice(Math.max(0, i - 24), i) + q);
      if (!times.length) c.why = 'no time'; else if (times.length > 1 || days.length > 1) c.why = 'several'; else if (t.half && !style24) c.why = 'half'; else if (!days.length && whole.length > 1) c.why = 'which day';
      else { const day = days[0] ?? whole[0] ?? said; c.at = atWall(day[0], day[1], day[2] + (t.midnight ? 1 : 0), t.h, tz) + t.m * MIN; c.dayGiven = !!(days.length || whole.length); }
    }
    out.push(c);
  }
  // "Went off at 11pm, restored at 2am": with no day of its own, the end belongs to the next morning.
  for (const [a, b] of [['went_off', 'came_back'], ['went_off', 'expected_back'], ['planned_from', 'planned_to']]) { const s = out.find((c) => c.what === a), e = out.find((c) => c.what === b); if (s?.at && e?.at && e.at < s.at && !namedDays(e.quote, said).length) e.at += DAY; }
  return out;
}

/** Reads the message without any model, for when none will answer. Plain English only, and only where a sentence says one thing. */
export function byWords(text) {
  const out = [];
  for (const s of text.split(/(?<=[.!?])\s+(?=[A-Z])|\n+/)) {
    if (clockTimes(s).length !== 1) continue; const t = flat(s), back = /\b(restored|restoration|back on|came back|returned|resumed)\b/.test(t), off = /\b(interrupt|went off|outage (started|began|occurred)|lost supply|tripped|failed at|cut at|loss of supply)/.test(t), will = /\b(will|expected|expect|estimated|should|hope)\b/.test(t);
    if (back !== off) out.push({ what: back ? (will ? 'expected_back' : 'came_back') : 'went_off', quote: s.trim() });
  }
  return out;
}

const long = (tz) => { const c = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), d = new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'long' }); return (t) => `${c.format(t)} on ${d.format(t)}`; };
const gap = (ms) => { const m = Math.floor(Math.abs(ms) / MIN), h = Math.floor(m / 60); return [h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' '); };
const apart = (a, b) => gap((Math.floor(a / MIN) - Math.floor(b / MIN)) * MIN); // between the minutes as shown, so the sum always works out
const PROBLEM = { 'no time': 'They didn\u2019t give a time.', several: 'They gave more than one time or day here, so it can\u2019t be matched to one moment.', half: 'They didn\u2019t say morning or evening, so this could be either.', 'which day': 'They named more than one day, and it isn\u2019t clear which one this belongs to.' };

/** Holds each claim against the record. `verdict` is agrees, differs or unknown; `letter` is the sentence for the complaint, when there is one. */
export function compare(claims, readings, now, tz) {
  const list = stretches(readings, now + 1), all = cuts(list, now), heard = present(list, readings, now).heard ?? 0, say = long(tz), at = (t) => list.find((s) => s.from <= t && t < s.to)?.state ?? 'gap';
  // While a home is silent its cut is still open, but nobody has seen it off since the last word.
  const seenOff = (c) => (c.to === null ? Math.min(now, Math.max(heard, c.from)) : c.to), steady = (t) => [-NEAR, 0, NEAR].every((d) => t + d > now || at(t + d) === 'on');
  // Two times can only contradict each other if somebody was watching from one to the other. Otherwise they may be two different cuts.
  const blind = (a, b) => !(list[0]?.from <= a) || b - Math.max(a, heard) > HOLD || list.some((s) => s.state === 'gap' && Math.min(s.to, b) - Math.max(s.from, a) > HOLD), UNSURE = 'Nobody was watching for part of the time in between, so these could be two different cuts.', ASK = 'I have no readings for part of the time in between. Is this the same cut?';
  return claims.map((c) => {
    if (c.what === 'cause') return { ...c, verdict: 'cause', text: 'The record can\u2019t say why the power went off.', letter: `You gave the cause as \u201c${c.quote.replace(/^(due to|because of|caused by)\s+/i, '').replace(/[.,;]+$/, '')}\u201d.` };
    const done = (verdict, text, letter = null) => ({ ...c, verdict, text, letter });
    if (c.at === null) return done('unknown', PROBLEM[c.why], c.why === 'half' ? `You wrote \u201c${c.quote}\u201d. Please say whether that is morning or evening.` : null);
    const T = c.at, theirs = say(T), start = c.what === 'went_off' || c.what === 'planned_from'; if (T > now) return done('unknown', `${theirs} hasn\u2019t come yet.`);
    // Power can only come back from a cut that had already begun.
    const near = all.filter((k) => k.from <= (start ? T + REACH : T + NEAR) && seenOff(k) >= T - REACH), pick = near.sort((a, b) => Math.abs((start ? a.from : seenOff(a)) - T) - Math.abs((start ? b.from : seenOff(b)) - T))[0];
    const later = start ? null : all.filter((k) => k.from > T + NEAR && k.from <= T + REACH).sort((a, b) => a.from - b.from)[0], when = `${c.by ? 'by' : 'at'} ${theirs}`;
    const none = () => (steady(T) ? done(c.by ? 'unknown' : 'differs', later ? `The record saw the power on at ${theirs}, and off ${later.startSeen ? 'from' : 'by'} ${say(later.from)}.` : `The record saw the power on at ${theirs}, with no cut within three hours of it.`, c.by ? null : `You say ${start ? 'the power went off' : 'it came back'} at ${theirs}. My record shows the power was on at that time.`) : done('unknown', `Nobody was watching at ${theirs}, so the record can\u2019t say.`));
    if (!pick) return none();
    if (start) {
      const d = pick.from - T, told = c.what === 'planned_from' ? `You planned to switch off at ${theirs}` : `You say the power went off at ${theirs}`;
      const agree = pick.startSeen && Math.abs(d) <= NEAR; if (!agree && (pick.startSeen || d < -NEAR) && blind(Math.min(T, pick.from), Math.max(T, pick.from))) return done('unknown', `The record ${pick.startSeen ? 'saw it go off at' : 'has it already off by'} ${say(pick.from)}, ${apart(pick.from, T)} ${d < 0 ? 'earlier' : 'later'}. ${UNSURE}`, `${told}. My record shows it ${pick.startSeen ? 'went off at' : 'was already off by'} ${say(pick.from)}. ${ASK}`);
      if (pick.startSeen) return agree ? done('agrees', `The record saw it go off at ${say(pick.from)}.`) : done('differs', `The record saw it go off at ${say(pick.from)}, ${apart(pick.from, T)} ${d < 0 ? 'earlier' : 'later'}.`, `${told}. My record shows it went off at ${say(pick.from)}, ${apart(pick.from, T)} ${d < 0 ? 'earlier' : 'later'}.`);
      return d < -NEAR ? done('differs', `It was already off by ${say(pick.from)}, before the time they give.`, `${told}. My record shows it was already off by ${say(pick.from)}.`) : done('unknown', `The power was already off when the watching began at ${say(pick.from)}, so the start wasn\u2019t seen.`);
    }
    const last = seenOff(pick), told = c.what === 'came_back' ? `You say the power came back ${when}` : c.what === 'expected_back' ? `You expected the power back ${when}` : `You planned to finish ${when}`;
    if (last > T + NEAR && pick.from <= T) return done('differs', pick.endSeen && pick.to !== null ? `It was still off. The record saw it come back at ${say(pick.to)}, ${apart(last, T)} later.` : `It was still off at ${say(last)}, ${apart(last, T)} after the time they give.`, pick.endSeen && pick.to !== null ? `${told}. My record shows it came back at ${say(pick.to)}, ${apart(last, T)} later.` : `${told}. My record shows it was still off at ${say(last)}.`);
    if (pick.to !== null && pick.endSeen) return Math.abs(pick.to - T) <= NEAR ? done('agrees', `The record saw it come back at ${say(pick.to)}.`) : last < T ? (c.by || c.what !== 'came_back') ? done('agrees', `The record saw it come back at ${say(pick.to)}, before the time they give.`) : blind(last, T) ? done('unknown', `The record saw it come back at ${say(pick.to)}, ${apart(T, last)} earlier. ${UNSURE}`, `${told}. My record shows it came back at ${say(pick.to)}. ${ASK}`) : done('differs', `The record saw it come back at ${say(pick.to)}, ${apart(T, last)} earlier.`, `${told}. My record shows it came back at ${say(pick.to)}.`) : none();
    return at(T) === 'on' ? done('unknown', `The power was on at ${theirs}, but the record didn\u2019t see the moment it came back.`) : done('unknown', `Nobody was watching when it came back. The record last saw it off at ${say(last)}.`);
  });
}
