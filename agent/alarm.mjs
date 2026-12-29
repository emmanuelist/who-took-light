// Silence is what wakes this agent. After each reading it goes to sleep with an alarm set for the moment
// the next one is overdue. A reading in time wakes it early. If none comes, the alarm does.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';

export function makeAlarm({ due, onRing, busy, hold, quietFor = 6000, sleep = suspend, now = Date.now }) {
  let calm = now(), going = false, asleepAt = 0;
  const step = async () => {
    const t = now(), at = due();
    if (busy() || hold()) { calm = t; return; }
    if (at !== null && t >= at) { onRing(asleepAt > 0 && t - asleepAt < 10_000 + (at - asleepAt)); calm = t; return; }
    if (at === null || going || t - calm < quietFor || at - t < 3000) return;
    going = true; asleepAt = t;
    try { await sleep(at - t); } catch (e) { console.error('alarm: could not sleep:', e.message); }
    calm = now(); going = false;
  };
  return { step, start: () => setInterval(step, 1000), stir: () => { calm = now(); } };
}
const suspend = (ms) => new Promise((ok, no) => execFile('sprite-env', ['suspend', '--wake-after', String(Math.ceil(ms))], { timeout: 20_000 }, (e) => (e ? no(e) : ok())));
export const onSprite = () => existsSync('/.sprite/api.sock');
