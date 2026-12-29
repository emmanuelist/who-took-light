# State
_Last verified: 2026-12-29 14:50 WAT_

**Thesis:** When the power goes, your router goes with it. This agent lives somewhere else, so it still notices.
**Milestone:** M1 · Walking skeleton (due 2026-12-30T08:55Z) · **Deadline:** 2027-01-02T07:59Z
**Next action:** the ten-minute socket test on the test home (builder), then a fresh review of the whole page, then README and video.
**Blocked on the builder:** a ten-minute socket test on the test home, no overnight runs (D-011); card on the Fly account; exact supply band.

## Works (verified this session)
| What | Checked by | Evidence |
|---|---|---|
| Record rules, refusals, resends, wrong clocks, alarm | tests | E-001 |
| Visitors link their own device for a day | test Sprite, in real time, pretend charger | E-006 |
| Company message checked against the record, and put in the letter | test Sprite, real free model | E-007 |
| Filing the record in Box | real Box account, copies compared | E-005 |
| Silence wakes the agent, then true times fill in | real Sprite, stand-in charger | E-002 |
| Public page in every state, 320 to 1440 px, live updates | rendered locally on test records | page check, kept private for now |

## Deployed
| What | Where | Checked |
|---|---|---|
| The real home | https://whotooklight-caqt3.sprites.app (Sprite `whotooklight`) | 2026-12-29 |
| Test home, safe to send readings to | https://whotooklight-test-caqt3.sprites.app (`look-in` schedule paused) | 2026-12-29 |
| Design page, for the phone check | https://plug-spike-caqt3.sprites.app/block | 2026-12-29 |

## Not checked
- A real phone for longer than eight minutes, and what the charger reads at 100%
- A full day sheet in Box, an answer from the two fallback AI models, running cost
- A real message from a real company about a cut at the real home
- The sound, by ear; a screen reader

## Open questions
- Make the repo public, and when (builder)
