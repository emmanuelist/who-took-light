# State
_Last verified: 2026-12-29 13:25 WAT_

**Thesis:** When the power goes, your router goes with it. This agent lives somewhere else, so it still notices.
**Milestone:** M1 · Walking skeleton (due 2026-12-30T08:55Z) · **Deadline:** 2027-01-02T07:59Z
**Next action:** the spare phone opens its private link in Chrome and stays in a socket with no inverter behind it, overnight.
**Blocked on the builder:** phone left in the socket with the page in front; Box connected to the `whotooklight` Sprite; card on the Fly account; exact supply band.

## Works (verified this session)
| What | Checked by | Evidence |
|---|---|---|
| Record rules, refusals, resends, wrong clocks, alarm | tests | E-001 |
| Filing the record in Box | stand-in for Box only | E-003 |
| Silence wakes the agent, then true times fill in | real Sprite, stand-in charger | E-002 |
| Public page in every state, 320 to 1440 px, live updates | rendered locally on test records | page check, kept private for now |

## Deployed
| What | Where | Checked |
|---|---|---|
| The real home | https://whotooklight-caqt3.sprites.app (Sprite `whotooklight`) | 2026-12-29 |
| Test home, safe to send readings to | https://whotooklight-test-caqt3.sprites.app (`look-in` schedule paused) | 2026-12-29 |
| Design page, for the phone check | https://plug-spike-caqt3.sprites.app/block | 2026-12-29 |

## Not checked
- A real phone overnight, and what the charger reads at 100%
- A real upload to Box (not connected yet), AI model beyond one sample message, running cost
- The sound, by ear; a screen reader

## Open questions
- Pair a visitor's own device for a day? D-005 (builder)
- Make the repo public, and when (builder)
