// A visitor's own device, watched by the agent for one day. home.js reads the charger and sends; this file tells the visitor what the agent made of it.
const GUEST = (() => {
  const [key, id, ends] = location.hash.slice(1).split('.'); let g = key && id && ends ? { key, id, ends: Number(ends) } : null;
  try { if (g) localStorage.setItem('guest', JSON.stringify(g)); else g = JSON.parse(localStorage.getItem('guest')); } catch { /* storage is blocked: the link still works while this page is open */ }
  if (location.hash) history.replaceState(null, '', '/plug'); return g && Date.now() < g.ends ? g : null;
})();
const QUIET_AFTER = 151_000, el = (id) => document.getElementById(id), sharp = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const LAST = GUEST && `heard:${GUEST.id}`; let lastOk = 0; try { lastOk = Number(localStorage.getItem(LAST)) || 0; } catch { /* nothing remembered */ }
let over = !GUEST, unseen = false, awayAt = 0, back = 0, seen = null, seenAt = 0, skew = 0, slack = 0; // skew: how far the agent's clock is ahead of this one, give or take slack
const forget = () => { try { localStorage.removeItem('guest'); if (GUEST) { localStorage.removeItem(`readings:${GUEST.id}`); localStorage.removeItem(LAST); } } catch { /* nothing was stored */ } };
function finish(head, line) { over = true; forget(); document.body.dataset.power = 'wait'; document.body.removeAttribute('data-trouble'); el('says').textContent = head; el('sent').textContent = line; for (const id of ['right', 'bin', 'kept']) el(id).hidden = true; el('tip').innerHTML = '<a href="/" style="color:inherit">Back to the real home</a>'; }
const text = (id, t) => { if (el(id).textContent !== t) el(id).textContent = t; }; // unchanged words are left alone, so a screen reader isn't told twice

/** Called by home.js after every attempt to send. */
function sendResult(ok, lastSent) { if (over) return; if (!ok && lastSent && (!awayAt || back) && (!navigator.onLine || Date.now() - lastSent > 90_000)) { // one failed try is not silence
    awayAt = lastSent; back = 0; unseen = false; }
  if (ok) { if (lastOk && Date.now() - lastOk > 100_000 && !(awayAt && (!back || awayAt >= lastOk))) returned(); lastOk = Date.now(); try { localStorage.setItem(LAST, lastOk); } catch { /* only matters after a reload */ } }
  if (ok && awayAt && !back) { back = Date.now(); check(); } draw(); }
/** The page was closed or out of sight, so nobody could see the charger. */
function returned() { if (over || !lastOk || (awayAt && !back)) return; awayAt = lastOk; back = Date.now(); unseen = true; check(); }
function draw() {
  if (over) return; const gone = awayAt && !back, mine = awayAt && back && seenAt > back ? seen.notices.find((n) => n.state.startsWith('quiet') && n.at - skew > awayAt) : null; let head = 'Now disappear', line = 'The agent lives somewhere else. Go silent, and see if it notices.', steps = true;
  if (gone) { const due = awayAt + QUIET_AFTER; steps = false; head = 'You\u2019ve disappeared'; line = Date.now() < due + 3000 ? `The agent last heard from you at ${sharp(awayAt)}. It should notice at about ${sharp(due)}. Stay away until then.` : `The agent should have noticed at about ${sharp(due)}. Turn your internet back on to find out.`; }
  else if (mine) { steps = false; head = `It noticed at ${sharp(mine.at - skew)}`; const c = seen.cuts.find((k) => (k.to ?? Infinity) - skew > awayAt + slack); line = `${mine.woke ? 'Your silence woke it up.' : 'Something was keeping it awake, such as another open page, and it saw you had gone silent.'} ${c ? `When you came back, this device filled in what it missed: power off ${c.startSeen ? 'at' : 'by'} ${sharp(c.from - skew)}${c.to === null ? ', and still off.' : c.endSeen ? `, back at ${sharp(c.to - skew)}.` : '. It didn\u2019t see the power come back.'}` : unseen ? 'It can\u2019t know whether you had power while this page was out of sight, so it marked that time as not recorded.' : 'When you came back, this device told it the power had stayed on.'}`; }
  else if (awayAt && back && seenAt > back && Date.now() - back < 60_000) { head = 'Back too soon'; line = 'The agent waits two and a half minutes before it calls it silence. Try again, and stay away a little longer.'; }
  text('head', head); text('line', line); el('steps').hidden = el('cut').hidden = !steps; el('share').hidden = !seen?.notices.some((n) => n.state.startsWith('quiet')); // another open page would keep the agent awake, so it waits for the first result
  if (seen) { const SAID = { on: 'Power on', off: 'Power off', quiet: 'You went quiet', 'quiet-off': 'You went quiet with the power off' }; el('past').hidden = !seen.notices.length; el('story').innerHTML = seen.notices.slice(0, 8).map((n, i) => `<li><time datetime="${new Date(n.at).toISOString()}">${sharp(n.at - skew)}</time><span>${n.state === 'off' && seen.notices[i + 1]?.state === 'quiet-off' ? 'Heard again. Power still off' : SAID[n.state]}${n.woke ? '. The silence woke the agent.' : '.'}</span></li>`).join(''); }
}
async function check() { if (over || document.hidden || (awayAt && !back)) return; try { const t0 = Date.now(), r = await fetch(`/api/record/${GUEST.id}`, { signal: AbortSignal.timeout(15_000) }); if (r.status === 410) return finish('Your day is over', 'Your readings have been deleted.'); if (r.ok) { seen = await r.json(); seenAt = Date.now(); const d = seen.now - (t0 + seenAt) / 2; slack = (seenAt - t0) / 2; skew = Math.abs(d) > 5000 + slack ? d : 0; draw(); // a slow answer isn't a wrong clock
      } } catch { /* offline: home.js already says so */ } }
if (!GUEST) finish('No plug here yet', 'Start from the front page with \u201cTry your own plug\u201d.');
else {
  text('kept', `Kept until ${new Date(GUEST.ends).toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false })}, then deleted. No name, no email. Anyone you give the link to can see when this device had power.`);
  const url = `${location.origin}/at/${GUEST.id}`;
  el('share').onclick = async () => { if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ url }); } catch (e) { if (e.name !== 'AbortError') text('shared', url); } return; } try { await navigator.clipboard.writeText(url); text('shared', 'Link copied. Open it on another phone or computer.'); } catch { text('shared', url); } };
  let sure = 0; el('bin').onclick = async () => { if (Date.now() - sure > 6000) { sure = Date.now(); el('bin').textContent = 'Press again to delete it now'; setTimeout(() => { if (!over) el('bin').textContent = 'Stop and delete everything'; }, 6000); return; }
    el('bin').disabled = true; try { const r = await fetch('/api/guests', { method: 'DELETE', headers: { 'x-key': GUEST.key }, signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(String(r.status)); finish('Deleted', 'The agent no longer has anything from this device.'); } catch { el('bin').disabled = false; el('bin').textContent = 'Couldn\u2019t reach the agent. Try again'; sure = 0; } };
  addEventListener('offline', () => sendResult(false, sentAt)); addEventListener('online', () => { if (last !== null) add('beat'); }); // both come from home.js
  let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else if (hid && Date.now() - hid > 5000) returned(); });
  draw(); setTimeout(check, 2500); setInterval(check, 10_000); setInterval(draw, 1000);
}
