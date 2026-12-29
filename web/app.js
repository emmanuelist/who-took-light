// The page. Everything it says about the home comes from /api/record; everything it says about your own plug comes from your own device.
const $ = (id) => document.getElementById(id), g = $('g'), cells = [], two = (n) => String(n).padStart(2, '0'), { MIN, HOUR, span, took } = Words;
const OF = location.pathname.match(/^\/at\/([\w-]{22})$/)?.[1]; // set when this is a visitor's own record
let R = JSON.parse($('first').textContent), gone = !!R?.gone, live = null, own = null, days = [], nowH = 0, F = null, at = -1, lostAt = 0;
if (gone) R = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const clock = (t) => Words.clock(R, t), weekday = (t) => Words.weekday(R, t), when = (t) => Words.when(R, t), full = (t) => Words.fmt(R.home.tz, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(t), longWhen = (t) => `${clock(t)} on ${full(t)}`;

const seen = () => (R && (R.state === 'on' || R.state === 'off') ? R.state : 'gap');
// An hour seen only in part still shows what was seen: the shutter comes down over the rest.
const hourOf = (d, h) => (own || !R || (d === 6 && h === nowH) ? null : R.days[d].hours[h]), room = (x) => (x.on + x.off < 1 ? 'gap' : x.on >= x.off ? 'on' : 'off');
let marked = -1; // the hour of the last cut, while nothing is happening now
const stateOf = (d, h) => { if (d * 24 + h === marked) return 'off'; if (d === 6 && h === nowH) return own ? own.state : seen(); if (d === 6 && h > nowH) return 'later'; const x = hourOf(d, h); return !x ? 'gap' : x.state === 'later' ? 'later' : room(x); };
const coverOf = (d, h) => { if (d * 24 + h === marked) return 0; const x = hourOf(d, h); if (!x || x.state === 'later' || room(x) === 'gap') return 0; const f = x.gap / (x.on + x.off + x.gap); return f < 0.04 ? 0 : Math.min(0.92, f); };
g.innerHTML = '<div class="today" id="now"></div><div class="past" id="past"></div><p class="before" id="before"></p>';
for (let d = 0; d < 7; d++) {
  if (d < 6) $('past').insertAdjacentHTML('beforeend', `<span class="dl"></span>`);
  for (let h = 0; h < 24; h++) { const el = document.createElement('i'), no = d === 6 ? document.createElement('span') : null; if (no) { no.className = 'no'; no.textContent = two(h); } $(d === 6 ? 'now' : 'past').append(el, ...(no ? [no] : [])); cells.push({ el, no, d, h, id: d * 24 + h, get now() { return d === 6 && h === nowH; }, get mark() { return d * 24 + h === marked; }, state: () => stateOf(d, h), cover: () => coverOf(d, h) }); }
}
for (const h of [0, 6, 12, 18]) $('past').insertAdjacentHTML('beforeend', `<span class="t" style="grid-column:${h + 2}/span 6">${two(h)}:00</span>`);
const wide = matchMedia('(min-width:1160px)'); let per = 12, first = 6; // hours on a floor today, and the first day with anything recorded
/** The building has a floor for every day it was watched. Today gets big windows, and rises through the day: no floor is built before its first hour. */
function floors() {
  per = own ? (wide.matches ? 6 : 3) : wide.matches ? 12 : 6; const a = own ? from() : 0, z = own ? a + 5 : Math.min(23, (Math.floor(nowH / per) + 1) * per - 1), tall = Math.floor((z - a) / per) + 1;
  first = own || !R ? 6 : R.days.findIndex((x) => x.on + x.off > 0); if (first < 0) first = 6;
  g.style.setProperty('--per', per); g.style.setProperty('--tall', tall); g.style.setProperty('--past', 6 - first);
  for (const c of cells) { const show = c.d === 6 ? c.h >= a && c.h <= z : c.d >= first; c.el.hidden = !show; if (c.no) c.no.hidden = !show; if (!show) continue;
    if (c.d < 6) { c.el.style.gridArea = `${6 - c.d}/${c.h + 2}`; continue; }
    const n = c.h - a, r = 2 * (tall - 1 - Math.floor(n / per)) + 1, col = (n % per) + 1; c.el.style.gridArea = `${r}/${col}`; c.no.style.gridArea = `${r + 1}/${col}`; c.no.classList.toggle('is', c.now); }
  g.querySelectorAll('.dl').forEach((e, d) => { e.hidden = d < first; e.style.gridArea = `${6 - d}/1`; e.textContent = days[d]; }); $('past').hidden = first === 6; g.querySelectorAll('.t').forEach((e) => { e.style.gridRow = 7 - first; });
  $('before').hidden = !!own || !R || !!R.guest || first === 0; if (R && !own) $('before').textContent = R.state === 'never' ? 'A floor is added for every day it\u2019s watched.' : R.now - R.heard > 6 * 24 * HOUR && R.days.every((d) => !(d.on + d.off)) ? 'Nobody was watching in the last seven days.' : `Nobody was watching before ${first === 6 ? 'today' : full(R.days[first].from + 12 * HOUR).split(',')[0]}. A floor is added every day.`;
}
wide.addEventListener('change', () => { paint(); pin(); });
const nowI = () => cells.findIndex((c) => c.now), from = () => Math.max(0, Math.min(18, nowH - 4)), out = (h) => !!own && (h < from() || h > from() + 5);
function mark() { const l = own ? null : Words.last(R), d = l ? R.days.findIndex((x) => l.cut.from >= x.from && l.cut.from < x.to) : -1, h = d < 0 ? 0 : Number(clock(l.cut.from).slice(0, 2)); marked = d < 0 || (d === 6 && h === nowH) ? -1 : d * 24 + h; $('last').hidden = !l; $('last').textContent = l?.text ?? ''; $('last').disabled = marked < 0; }
function paint() { mark(); document.body.classList.toggle('zoom', !!own); floors(); cells.forEach((c, i) => { c.el.className = `w ${c.state()}${c.now ? ' now' : ''}${i === at && !c.now ? ' sel' : ''}`; c.el.style.setProperty('--c', c.cover()); }); if (!own && (at < 0 || cells[at].now)) $('tag').textContent = here(); $('hour').min = first * 24; F?.refresh(); }
const NAMES = { on: 'power on', off: 'power off', gap: 'not recorded', later: 'later' };
function told(c) { // an hour that was only partly on says so
  if (c.now || own) return NAMES[c.state()]; const x = R?.days[c.d].hours[c.h]; if (!x || x.state === 'later') return NAMES[c.state()];
  const parts = [[x.on, 'on'], [x.off, 'off'], [x.gap, 'not recorded']].filter((p) => p[0] > 0); return parts.length < 2 ? NAMES[x.state] : parts.map((p) => `${p[0]} min ${p[1]}`).join(', ');
}
const here = () => (own || !R || marked >= 0 ? 'Now' : `Now, ${NAMES[seen()]}`);
function pin() { const c = cells[at < 0 ? nowI() : at], n = c.el.getBoundingClientRect(), b = $('b').getBoundingClientRect(), s = $('tag'), x = Math.max(4, Math.min(b.width - s.offsetWidth - 4, (n.left + n.right) / 2 - b.left - s.offsetWidth / 2)); s.style.transform = `translate(${Math.round(x)}px,${Math.round(n.top - b.top - $('b').clientTop - s.offsetHeight - 5)}px)`;
  const o = $('was'), m = cells[marked]; o.hidden = !m || m === c; if (o.hidden) return; const q = m.el.getBoundingClientRect(), y = q.top - b.top - $('b').clientTop - Math.round(o.offsetHeight * .5), left = Math.max(4, Math.min(b.width - o.offsetWidth - 4, (q.left + q.right) / 2 - b.left - o.offsetWidth / 2)); o.style.transform = `translate(${Math.round(left)}px,${Math.round(y)}px)`;
  if (Math.abs(q.top - n.top) < 4 && left < x + s.offsetWidth + 6 && left + o.offsetWidth + 6 > x) o.hidden = true; }
function show(i) { if (i === at) return; cells[at]?.el.classList.remove('sel'); at = i; const c = cells[i < 0 ? nowI() : i]; if (!c.now) c.el.classList.add('sel');
  const txt = `${c.d === 6 ? 'Today' : days[c.d]} ${two(c.h)}:00, ${told(c)}`; $('tag').textContent = i < 0 || c.now ? here() : txt; $('hour').value = c.id; $('hour').setAttribute('aria-valuetext', c.now ? `Now, ${told(c)}` : txt); pin(); }
const near = (e) => { let best = 0, bd = 1e9; cells.forEach((c, i) => { const r = c.el.getBoundingClientRect(); if (!r.width) return; const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), k = dx * dx + dy * dy; if (k < bd) { bd = k; best = i; } }); return best; };
g.addEventListener('pointermove', (e) => show(near(e))); g.addEventListener('pointerdown', (e) => show(near(e))); g.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(-1); });
$('hour').addEventListener('input', (e) => { const c = cells[+e.target.value]; if (c.el.hidden) e.target.value = cells[at < 0 ? nowI() : at].id; else show(c.id); });
$('hour').addEventListener('keydown', (e) => { const i = at < 0 ? nowI() : at, c = cells[i], up = c.d === 6 ? per : 24, down = c.d === 6 && c.h >= per && !cells[i - per].el.hidden ? per : 24, k = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: up, ArrowDown: -down }[e.key]; if (k == null) return; e.preventDefault(); const n = cells[i + k]; if (n && !n.el.hidden) show(i + k); });
$('last').onclick = () => { if (marked < 0) return; $('b').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); show(marked); };
$('hour').addEventListener('focus', () => $('b').scrollIntoView({ block: 'nearest' }));
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') F?.look(0.5 + (e.clientX / innerWidth - 0.5) * 0.9, 0.35 + (e.clientY / innerHeight - 0.5) * 0.8); }, { passive: true });
addEventListener('scroll', () => F?.look(0.5, 0.3 + (scrollY / innerHeight) * 0.8), { passive: true });

// The words.
function word(h, since, len, why, lang = 'en') { $('phrase').textContent = h; $('phrase').lang = lang; $('since').textContent = since; $('len').textContent = len; $('heard').textContent = why; }
const speak = () => { $('announce').textContent = [$('phrase'), $('since'), $('len'), $('heard')].map((e) => e.textContent).filter(Boolean).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`)).join(' '); };
function tell() {
  if (!R && !gone) return word('Can\u2019t reach the agent.', 'Trying again', '', 'The record is safe where it is. This page just can\u2019t read it right now.');
  const w = Words.tell(R, !!OF); word(w.phrase, w.since, w.len, w.heard, w.lang);
}

// The record.
const HEAD = '<thead><tr><th scope="col">Power went off</th><th scope="col">Came back</th><th scope="col">Time without</th></tr></thead>', table = (rows) => `<table>${HEAD}<tbody>${rows.join('')}</tbody></table>`;
const quietly = (t) => `<p style="color:var(--soft)">${t}</p>`;
function ledger() {
  if (own || !R) return; const today = R.days[6], sum = (k) => R.days.reduce((s, d) => s + d[k], 0), any = R.state !== 'never';
  $('place').textContent = R.home.place; $('watch').textContent = !any ? 'Not started' : R.state !== 'quiet' && R.now - R.heard < 3 * MIN ? (OF ? 'Live from their plug' : 'Live from home') : `Last heard ${when(R.heard)}`; $('watch').classList.toggle('live', any && R.state !== 'quiet' && R.now - R.heard < 3 * MIN);
  $('rule').textContent = OF ? `A visitor asked the agent to watch this plug. Kept until ${when(R.guest.ends)} at the latest, then deleted.` : R.home.promise ? `This home was promised ${R.home.promise} hours of power a day.` : 'Every cut this home has seen in the last seven days. If we weren\u2019t watching, it says so.';
  $('today').textContent = span(today.on); $('todayt').textContent = `of power ${today.gap > MIN ? 'seen' : 'so far'} today.${today.gap > MIN ? ` Not recorded: ${span(today.gap)}.` : ''}`; $('panes').hidden = !R.home.promise;
  if (R.home.promise) { $('panes').style.setProperty('--n', R.home.promise); $('panes').innerHTML = Array.from({ length: R.home.promise }, (_, i) => `<i style="--f:${Math.max(0, Math.min(1, today.on / HOUR - i)).toFixed(2)}"></i>`).join(''); $('todayt').textContent += ' Each pane is one promised hour.'; }
const days7 = R.days.filter((d) => d.on + d.off > 0), one = days7.length < 2, off = one ? today.off : sum('off'), missed = one ? 0 : days7.reduce((n, d) => n + d.gap, 0); // days nobody watched aren't counted as missed
  $('week').textContent = span(off); $('weekt').textContent = one ? 'without power that we saw today.' : `without power since ${full(days7[0].from + 12 * HOUR).split(',')[0]}. On for ${span(sum('on'))}.${missed > MIN ? ` Not recorded: ${span(missed)}.` : ''}`;
  const rows = R.cuts.map((c) => `<tr><td>${c.startSeen ? when(c.from) : `By ${when(c.from)}<small>Already off when we looked</small>`}</td><td>${c.to === null ? 'Still off' : c.endSeen ? when(c.to) : `Not known<small>Last seen off ${when(c.to)}</small>`}</td><td>${took(c)}</td></tr>`), open = $('log').querySelector('details')?.open;
  const blip = R.cuts.map((c) => c.atLeast && c.ms < MIN && c.to !== null), main = rows.filter((_, i) => !blip[i]), rest = [...main.slice(5), ...rows.filter((_, i) => blip[i])], some = main.length > 5 ? 'more' : 'under a minute'; $('log').innerHTML = rows.length ? (main.length ? table(main.slice(0, 5)) : '') + (rest.length ? `<details${open || !main.length ? ' open' : ''}><summary>Show ${rest.length} ${some}</summary>${table(rest)}</details>` : '') : quietly(any ? 'No cuts recorded in the last seven days.' : 'The first cut will appear here.');
  $('write').hidden = !!OF || !R.cuts.length || $('sheet').open;
  // One line for each sighting, with the silence that followed it, newest first.
  const whose = OF ? 'This plug' : 'Home', lines = []; for (const n of [...R.notices].reverse()) { const quiet = n.state.startsWith('quiet'), last = lines.at(-1); if (quiet && last && !last.quiet) last.quiet = n; else lines.push({ at: n.at, state: n.state, quiet: quiet ? n : null, again: n.state === 'off' && last?.quiet?.state === 'quiet-off' }); }
  const left = (n) => n.at - n.since < 150_000; // too soon to be silence: the device said it was leaving
  const went = (n) => (left(n) ? `The ${OF ? 'device' : 'phone'} stopped watching` : `${whose} went quiet`), mute = (n) => `${n.state === 'quiet-off' ? 'with the power still off' : ''}${n.woke ? `${n.state === 'quiet-off' ? '. ' : ''}The silence woke the agent` : ''}`;
  $('notes').hidden = !lines.length; $('woken').hidden = !!OF || R.notices.some((n) => n.woke); $('noted').innerHTML = lines.reverse().slice(0, 6).map((l) => { const q = l.quiet, alone = l.state.startsWith('quiet'), say = alone ? went(q) : l.again ? 'Heard again. Power still off' : l.state === 'on' ? 'Power on' : 'Power off', more = alone ? mute(q) : q ? `${went(q)} at ${when(q.at)}${q.woke ? '. The silence woke the agent' : ''}` : ''; return `<li><time datetime="${new Date(l.at).toISOString()}">${when(l.at)}</time><span class="sw"><i class="${alone ? 'c' : l.state === 'on' ? 'a' : 'b'}"></i></span><span><b>${say}</b>${more ? `<small>${more}.</small>` : ''}</span></li>`; }).join('');
  $('papers').hidden = !R.filed?.length; $('kept').hidden = !!OF; $('box').hidden = !R.home.box; if (R.home.box) $('box').firstElementChild.href = R.home.box; $('filed').innerHTML = (R.filed ?? []).map((f) => `<li><time datetime="${new Date(f.at).toISOString()}">${when(f.at)}</time><span>${f.name}${f.version < 2 ? '' : /^\d/.test(f.name) ? ', corrected' : f.version === 2 ? ', updated once' : `, updated ${f.version - 1} times`}</span></li>`).join('');
}

// The scene. Words are already true before any of this starts; it only changes the lighting.
let sound = true, ac = null, voice = null, opening = 0, lit = -1e9; try { sound = localStorage.getItem('sound') !== 'off'; } catch { /* no storage: sound stays on, and still waits for a press */ }
const glow = (on) => { document.documentElement.dataset.glow = on ? 'on' : 'off'; };
function scene(on) { glow(on); F?.power(on); face(on);
  const f = $('flood'); f.getAnimations().forEach((a) => a.cancel()); const quick = performance.now() - lit < 1000; lit = performance.now(); if (!on || quick || calm.matches) return;
  const n = document.querySelector('.now').getBoundingClientRect(), s = $('scene').getBoundingClientRect(); f.style.setProperty('--fx', `${(n.left + n.right) / 2 - s.left}px`); f.style.setProperty('--fy', `${(n.top + n.bottom) / 2 - s.top}px`);
  f.animate([{ transform: 'scale(.12)', opacity: 0 }, { transform: 'scale(.5)', opacity: 0.8, offset: 0.2, easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: 'scale(1)', opacity: 0 }], { duration: 1300, delay: 110, easing: 'ease-out' }); }
const face = (on) => { document.title = `${own ? (own.state === 'gap' ? 'Waiting for your plug' : on ? 'Power on' : 'Power off') : gone ? 'This record has ended' : !R ? 'Can\u2019t reach the agent' : { on: 'Power on', off: 'Power off', quiet: R.left && R.before ? `Power last seen ${R.before}` : OF ? 'This plug went quiet' : 'Home went quiet', never: 'No readings yet' }[R.state]} \u00b7 Who Took Light`; $('ico').href = Words.iconUrl(own ? (own.state === 'gap' ? 'gap' : on ? 'on' : 'off') : seen()); };
// Sound is made here, not downloaded: a relay dropping, the hum dying, a match. Only ever after a press.
const wakeSound = () => { if (!sound) return; try { ac ??= new AudioContext(); ac.resume(); } catch { ac = null; } };
function hear(on) { if (!sound) return; if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(on ? 30 : [40, 90, 70]); if (!ac || ac.state !== 'running') return;
  const t = ac.currentTime + 0.01, bus = ac.createGain(); voice?.gain.setTargetAtTime(0, t, 0.02); voice = bus; bus.gain.value = 0.5; bus.connect(ac.destination);
  const env = (pts, node) => { const v = ac.createGain(); v.gain.setValueAtTime(0, t); pts.forEach(([x, y]) => v.gain.linearRampToValueAtTime(y, t + x)); node.connect(v).connect(bus); };
  const tone = (hz, to, a, b, pts, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, t + a); o.frequency.exponentialRampToValueAtTime(to, t + b); env(pts, o); o.start(t + a); o.stop(t + b + 0.05); };
  const hiss = (kind, hz, len, pts) => { const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0), q = ac.createBiquadFilter(); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b; q.type = kind; q.frequency.value = hz; n.connect(q); env(pts, q); n.start(t); };
  if (on) { tone(95, 48, 0, 0.2, [[0.004, 0.7], [0.2, 0]]); hiss('lowpass', 900, 0.2, [[0.003, 0.4], [0.06, 0]]); tone(60, 120, 0.02, 1.2, [[0.02, 0], [0.25, 0.14], [0.6, 0.1], [1.2, 0]], 'triangle'); tone(240, 240, 0.02, 1, [[0.05, 0], [0.25, 0.025], [1, 0]]); }
  else { tone(120, 34, 0, 0.95, [[0.02, 0.12], [0.42, 0.12], [0.95, 0]], 'triangle'); tone(100, 44, 0.48, 0.75, [[0.478, 0], [0.484, 0.8], [0.75, 0]]); hiss('lowpass', 700, 0.7, [[0.478, 0], [0.484, 0.5], [0.58, 0]]); hiss('bandpass', 3400, 1.9, [[1.1, 0], [1.16, 0.22], [1.3, 0.1], [1.85, 0]]); } }
const label = () => { $('snd').textContent = sound ? 'Sound is on' : 'Sound is off'; $('snd').setAttribute('aria-pressed', sound); };
$('snd').onclick = () => { sound = !sound; try { localStorage.setItem('sound', sound ? 'on' : 'off'); } catch { /* the choice lasts for this visit only */ } if (sound) wakeSound(); else voice?.gain.setTargetAtTime(0, ac.currentTime, 0.02); label(); }; label();

// What the company said, once checked. `added` is what goes into the letter.
let added = [], reason = false;
// The letter. Every figure comes from the record; hours nobody saw are never counted as cuts.
function letter() { const plain = (ms) => span(ms).replaceAll('\u00a0', ' '), long = R.cuts.filter((k) => k.to === null || k.ms >= MIN), told = long.length ? long : R.cuts, brief = R.cuts.length - told.length, [c] = told, whole = R.days.filter((d) => d.full && d.on + d.off > 0);
  const L = ['To: [Your electricity company]', 'Account or meter number: [Your number]', 'Address: [Your address]', '', 'Hello,', ''];
  L.push(c.to === null ? `The power at my home ${c.startSeen ? 'went off' : 'was already off'} at ${longWhen(c.from)}. When I wrote this at ${longWhen(R.now)} it was still off.` : `The power at my home ${c.startSeen ? 'was off from' : 'was already off at'} ${longWhen(c.from)}${c.endSeen ? `${c.startSeen ? ' to' : ' and came back at'} ${longWhen(c.to)}` : ''}, ${took(c).replaceAll('\u00a0', ' ')} in all.`, '');
  if (R.home.promise && whole.length) L.push(`I was promised ${R.home.promise} hours a day. My record for the last ${whole.length === 1 ? 'full day' : `${whole.length} full days`}:`, '', ...whole.map((d) => `${d.date}: ${plain(d.on)} of power${d.gap > MIN ? `, ${plain(d.gap)} not recorded` : ''}`), '');
  L.push(`Cuts on my record in the last 7 days (${told.length}):`, '', ...[...told].reverse().map((k) => `${longWhen(k.from)} to ${k.to === null ? 'now' : k.endSeen ? longWhen(k.to) : 'a time I did not record'}: ${took(k).replaceAll('\u00a0', ' ')}`), ...(brief ? [`The power was also seen off ${brief === 1 ? 'once' : `${brief} times`} for under a minute.`] : []), '', ...(added.length ? ['What you told me, next to my record:', '', ...added, ''] : []), 'Please tell me:');
  [reason ? 'The times you have for the latest cut.' : 'What caused the latest cut, and the times you have for it.', ...(R.home.promise ? [`When supply will be back to the promised ${R.home.promise} hours a day.`] : ['Whether you expect more cuts here this week.']), 'The reference number for this complaint.'].forEach((q, i) => L.push(`${i + 1}. ${q}`));
  L.push('', 'How this was recorded: a phone plugged into a socket at home reports whether the socket has power. A separate service elsewhere keeps the record and notes when the home goes silent. Time that was not recorded is not counted as a cut. If your own times differ, please send them to me.', '', 'Thank you,', '[Your name]'); return L.join('\n'); }
const blanks = () => { const v = $('letter').value, n = (v.match(/\[[^\]]+\]/g) || []).length; $('lnote').textContent = n ? `${n} ${n === 1 ? 'blank' : 'blanks'} to fill in, marked with [brackets]. Change anything you like.` : 'Every blank is filled in. Read it once more before you send it.'; $('mail').href = `mailto:?subject=${encodeURIComponent('Complaint about my power supply')}&body=${encodeURIComponent(v)}`; };
let note = 0, draft = ''; const inform = (t) => { clearTimeout(note); $('sent').textContent = ''; requestAnimationFrame(() => { $('sent').textContent = t; }); note = setTimeout(() => { $('sent').textContent = ''; }, 4000); };
$('compose').onclick = () => { today(); const fresh = letter(); if (!$('letter').value || $('letter').value === draft) $('letter').value = draft = fresh; blanks(); $('sheet').showModal(); $('letter').scrollTop = 0; };
$('letter').oninput = blanks;
const WHAT = { went_off: 'When it went off', came_back: 'When it came back', expected_back: 'When they expected it back', planned_from: 'When the planned work starts', planned_to: 'When the planned work ends', cause: 'Why it went off' }, VERDICT = { agrees: 'Your record agrees', differs: 'Your record differs', unknown: 'Can\u2019t be compared', cause: 'Their reason' };
const today = () => { if (!$('got').value) $('got').value = $('got').max = new Intl.DateTimeFormat('en-CA', { timeZone: R.home.tz, dateStyle: 'short' }).format(R.now); };
const bring = (block) => $('asked').scrollIntoView({ block, behavior: calm.matches ? 'auto' : 'smooth' });
$('ask').onsubmit = async (e) => { e.preventDefault(); const b = $('check'), t0 = Date.now(), slow = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); $('asked').textContent = s < 20 ? 'Reading their message.' : 'Still reading. Free models can take up to a minute.'; }, 1000); b.disabled = true; $('checks').replaceChildren(); $('asked').textContent = 'Reading their message.'; bring('nearest');
  try { const r = await fetch('/api/claims', { method: 'POST', headers: { 'content-type': 'application/json', 'x-from': 'letter' }, body: JSON.stringify({ text: $('theirs').value, on: $('got').value }), signal: AbortSignal.timeout(75_000) }), j = await r.json(); clearInterval(slow); if (!r.ok) { $('asked').textContent = j.error; return; }
    const by = j.how === 'model' ? '' : ' No AI model was free, so the agent looked for the times itself.', timed = j.checks.filter((c) => c.what !== 'cause');
    $('checks').replaceChildren(...j.checks.map((c) => { const li = document.createElement('li'), add = (tag, text, cls = '') => { const n = document.createElement(tag); n.textContent = text; n.className = cls; li.append(n); }; li.className = c.verdict; add('b', WHAT[c.what]); add('q', c.quote); if (c.what !== 'cause') add('span', c.verdict === 'unknown' && c.letter ? 'Worth asking' : VERDICT[c.verdict], 'v'); add('span', c.text); return li; }));
    const lines = j.checks.map((c) => c.letter).filter(Boolean), was = $('letter').value; if (!timed.length) lines.push('You gave no time for when the power went off or came back.'); const nothing = !j.checks.length; if (nothing) lines.length = 0;
    const old = added.join('\n'); added = lines; reason = j.checks.some((c) => c.what === 'cause'); let put = lines.length > 0; const v = was;
    if (v === draft) $('letter').value = draft = letter(); else if (old && v.includes(old) && lines.length) $('letter').value = v.replace(old, () => lines.join('\n')); else if (lines.length) { const block = `What you told me, next to my record:\n\n${lines.join('\n')}\n\n`, i = v.indexOf('Please tell me:'); $('letter').value = i < 0 ? `${v.trimEnd()}\n\n${block.trimEnd()}` : v.slice(0, i) + block + v.slice(i); }
    blanks(); $('asked').textContent = nothing ? `Found no time or reason in that message.${by} Your letter is unchanged.` : `${timed.length ? 'Here is what they said, next to your record.' : 'They gave a reason but no time.'}${by}${put ? ` ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} added to your letter below.` : ' Nothing needed adding to your letter.'}`; }
  catch { $('asked').textContent = 'Couldn\u2019t reach the agent. Your message is still here, so try again.'; } finally { clearInterval(slow); b.disabled = false; bring($('checks').children.length ? 'start' : 'nearest'); } }; $('send').hidden = !navigator.share; $('mail').hidden = !!navigator.share;
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('letter').value); inform('Copied. Paste it wherever you send it.'); } catch { $('letter').focus(); $('letter').select(); inform('This browser blocked copying. The text is selected, so copy it yourself.'); } };
$('send').onclick = async () => { try { await navigator.share({ text: $('letter').value }); } catch (e) { if (e.name !== 'AbortError') inform('Sharing didn\u2019t work. Try copying instead.'); } };

// Reading the record. New news changes the words first, then the lights.
function take(next) { const was = seen(), h = nowH; R = next; lostAt = 0; if (own) return; nowH = Number(clock(R.now).slice(0, 2)); days = R.days.map((d) => weekday(Date.parse(`${d.date}T12:00Z`))); const is = seen(); tell(); ledger(); if (live !== null && (is !== was || h !== nowH)) { at = -1; } paint(); if (at < 0) { at = -2; show(-1); } if (live !== null && is !== was) { clearTimeout(opening); scene(is === 'on'); if (is !== 'gap') hear(is === 'on'); speak(); } live = is; }
async function refresh() { if (document.hidden || own || gone) return; try { const r = await fetch(OF ? `/api/record/${OF}` : '/api/record', { signal: AbortSignal.timeout(15_000) }); if (r.status === 410) { gone = true; R = null; ended(); tell(); paint(); scene(false); return; } const j = r.ok ? await r.json() : null; if (!j?.home) throw new Error(`Not a record (${r.status})`); take(j); face(live === 'on'); } catch { lostAt ||= Date.now(); if (!R) { tell(); face(false); } else if (Date.now() - lostAt > 60_000 && !own) { $('watch').textContent = 'Can\u2019t reach the agent. Trying again'; $('watch').classList.remove('live'); } } }
const ended = () => { document.querySelector('.foot').hidden = true; document.querySelector('.dock .quiet').hidden = true; $('watch').textContent = ''; $('watch').classList.remove('live'); };
if (gone) ended();
if (!R) { nowH = new Date().getHours(); days = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(Date.now() - (6 - i) * 864e5)); }
if (R) take(R); else { tell(); paint(); refresh(); }
at = -2; show(-1);
try { F = facade($('gl'), cells); } catch (e) { console.error(e); } if (!F) document.body.classList.add('flat');
new ResizeObserver(pin).observe($('b')); document.fonts.ready.then(pin);
// The way in: the week lights up in the order it happened, then the latest change plays once.
{ const on = seen() === 'on', known = seen() !== 'gap'; let played = calm.matches || !known; try { played ||= sessionStorage.getItem('opened') === R.state + R.since; sessionStorage.setItem('opened', R ? R.state + R.since : ''); } catch { /* no storage: play it */ }
  glow(on); F?.power(on, true); face(on); if (!played) { glow(!on); F?.power(!on, true); F?.open(); opening = setTimeout(() => scene(on), 1300); } }
setInterval(refresh, 10_000); document.addEventListener('visibilitychange', refresh);

// Try your own plug: a real, separate record that starts now and never leaves this device.
const tod = (t) => new Date(t).toLocaleTimeString([], { hour12: false }), secs = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 90 ? `${s} second${s === 1 ? '' : 's'}` : span(ms); };
let bat = null, busy = false;
function light(st) { at = -1; own.state = st; nowH = new Date().getHours(); paint(); at = -2; show(-1); scene(st === 'on'); }
function log() { const r = own.cuts.map((c) => `<tr><td>${c.lateStart ? 'Before ' : ''}${tod(c.a)}</td><td>${c.b ? (c.lateEnd ? 'Before ' : '') + tod(c.b) : 'Still off'}</td><td>${c.b ? (c.lateStart || c.lateEnd ? 'at least ' : '') + secs(c.min) : 'Counting'}</td></tr>`).reverse(); $('log').innerHTML = r.length ? table(r) : quietly(`No cuts yet. ${own.sim ? 'Cut the power' : 'Pull your plug'} and the first one appears here.`); $('week').textContent = String(own.cuts.length); $('weekt').textContent = `${own.cuts.length === 1 ? 'cut' : 'cuts'} ${own.sim ? 'simulated. None of these are real.' : 'recorded on this device'}`; }
function change(on, missed) { const t = Date.now(), open = own.cuts.findLast((c) => !c.b), sim = own.sim;
  if (on && open) { open.b = t; open.lateEnd = missed; ready(); open.min = Math.max(0, (missed ? own.hid : t) - open.a); word('Power\u2019s back.', `${missed ? 'Some time before' : 'Back at'} ${tod(t)}`, `Off for ${missed || open.lateStart ? 'at least ' : ''}${secs(open.min)}`, missed ? 'It came back while this page was hidden, so we missed the moment.' : sim ? 'Simulated, not a real reading.' : 'That was your own plug, read live. Next, let the agent watch it. Then leave, and see if it notices.'); }
  else if (on) word(sim ? 'Now cut the power.' : 'Now pull your plug.', sim ? 'This is a simulation' : 'This device is charging', '', sim ? 'Press the key and watch the lit window.' : 'Unplug it and keep this page open.');
  else { own.cuts.push({ a: t, lateStart: missed }); word(sim ? 'Power\u2019s out.' : 'You pulled the plug.', `${missed ? 'Some time before' : 'Power off at'} ${tod(t)}`, '', missed ? 'It went off while this page was hidden, so we missed the moment.' : sim ? 'Simulated, not a real reading.' : 'Your window went dark. Plug back in to bring the light back.'); }
  const first = !open && on; own.on = on; light(on ? 'on' : 'off'); if (!first && !missed) hear(on); if (sim) $('tryt').textContent = on ? 'Cut the power' : 'Bring it back'; else if (own.cuts.length) also(''); log(); speak(); }
function also(text, act) { $('also').hidden = !text; $('also').textContent = text; $('also').onclick = act; }
function begin(sim, on) { clearTimeout(opening); cells.forEach((c) => { c.was = own ? 2 : { on: 0, off: 1, gap: 2, later: 3 }[c.state()]; });
  const wd = new Intl.DateTimeFormat('en', { weekday: 'short' }), d0 = Date.now(), fresh = !own; days = Array.from({ length: 7 }, (_, i) => wd.format(d0 - (6 - i) * 864e5)); nowH = new Date().getHours();
  own = { sim, state: 'gap', cuts: [], on, hid: 0 }; if (fresh) F?.shut(); $('extra').hidden = false; for (const e of [$('write'), $('notes'), $('woken'), $('papers'), $('kept'), $('today').parentElement]) e.hidden = true;
  $('place').textContent = sim ? 'Simulation' : 'This device'; $('watch').textContent = sim ? 'Not a real reading' : 'Live from your plug'; $('watch').classList.toggle('live', !sim);
  $('rule').textContent = sim ? 'A pretend record, from the moment you started. Every earlier hour is marked not recorded.' : 'Your own record, from the moment you started. It stays on this device unless you let the agent watch. Then the agent keeps your readings for one day and deletes them. Every earlier hour is marked not recorded.'; }
const leave = () => { if (OF) location.href = '/'; else location.reload(); };
function simulate(why) { begin(true, true); $('try').hidden = $('try').disabled = false; $('ahead').hidden = true; $('end').textContent = 'The record'; $('end').onclick = null; $('trys').textContent = 'Simulated'; also('Back to the real home', leave); change(true, false); if (why) { $('heard').textContent = why; speak(); } $('try').onclick = () => { wakeSound(); change(!own.on, false); }; }
$('try').onclick = async () => { if (busy) return; busy = true; wakeSound(); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  try { bat = await navigator.getBattery(); } catch { return simulate('This browser can\u2019t read a charger. Chrome, Edge and Samsung Internet can.'); }
  begin(false, bat.charging); also('No battery in this device?', () => simulate(''));
  // The thing to pull now is a real plug, so there is no key to press until that has been done. Then the key offers the next step.
  const k = $('try'); k.hidden = true; $('ahead').hidden = false; $('ahead').textContent = mine ? 'Back to your plug' : 'Let the agent watch'; { const from = performance.now(); $('ahead').onclick = (e) => { if (performance.now() - from > 700) letWatch(e); }; } /* the second half of a double tap lands here */ $('end').focus({ preventScroll: true }); $('tryt').textContent = mine ? 'Back to your plug' : 'Let the agent watch'; $('trys').textContent = mine ? 'The agent is watching it' : 'One day, then deleted'; k.onclick = letWatch;
  $('end').textContent = 'End the test'; $('end').onclick = (e) => { e.preventDefault(); leave(); };
  if (bat.charging) change(true, false); else { word('Plug in first.', 'This device is on battery', '', 'Put it on charge, then pull the plug.'); light('gap'); log(); speak(); }
  bat.addEventListener('chargingchange', () => { if (!own.sim && !document.hidden && bat.charging !== own.on) change(bat.charging, false); });
  document.addEventListener('visibilitychange', () => { if (own.sim) return; if (document.hidden) { own.hid = Date.now(); return; } if (bat.charging !== own.on) change(bat.charging, true); else { $('heard').textContent = `We couldn\u2019t see your plug for ${secs(Date.now() - own.hid)} while this page was hidden.`; speak(); } }); };

// Let the agent watch this device too, for a day. From here on its readings do leave the device, so it only starts with a press.
let mine = null; try { mine = JSON.parse(localStorage.getItem('guest')); if (!(mine?.ends > Date.now())) mine = null; } catch { /* no storage: nothing to come back to */ }
if (mine && OF !== mine.id) { $('extra').hidden = false; also('Back to your own plug', () => { location.href = '/plug'; }); }
const ready = () => { if (own.sim || !$('try').hidden) return; $('try').hidden = false; $('ahead').hidden = true; };
async function letWatch(e) { if (mine) { location.href = '/plug'; return; } const k = e.currentTarget, failed = (t) => { $('heard').textContent = t; k.disabled = false; speak(); }; k.disabled = true; $('heard').textContent = 'Asking the agent.';
  try { const r = await fetch('/api/guests', { method: 'POST', headers: { 'content-type': 'application/json', 'x-from': 'plug' }, body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone }), signal: AbortSignal.timeout(20_000) }), g = await r.json(); if (own.sim) return; if (!r.ok) return failed(g.error); location.href = `/plug#${g.key}.${g.id}.${g.ends}`; }
  catch { if (!own.sim) failed('Couldn\u2019t reach the agent. Nothing was sent.'); } }
