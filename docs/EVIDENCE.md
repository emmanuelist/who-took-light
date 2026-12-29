# Evidence
## Claims
| # | Claim | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | When the power goes, your router goes with it. This agent lives somewhere else, so it still notices. | page description, package.json | E-002 | qualified: shown on a test Sprite with a stand-in charger, not yet in a real home | 2026-12-29 |
| C-2 | Hours nobody saw are never counted as cuts | the letter | E-001 | verified | 2026-12-29 |
| C-4 | The agent checks the company's message against the record, and the comparison goes into the letter | the letter | E-007 | verified on the test home's record; not yet on a real company's message about a cut at the real home | 2026-12-29 |
| C-5 | The silence woke the agent after about two and a half minutes; times filled in later were within 15 ms | README | E-002 | verified on a test Sprite with a pretend charger | 2026-12-29 |
| C-6 | Files in Box match what the agent sent | README | E-005 | verified | 2026-12-29 |
| C-7 | Visitors can link a device, and their readings are deleted within 24 hours or on request | README | E-006, `npm test` | verified; the 24-hour limit by test only | 2026-12-29 |
| C-8 | The README's steps run from a clean clone, 77 tests, no packages | README | clean clone of 4a30ef9: 72 of 72, five tests added since, starts, every README link answers | verified | 2026-12-29 |
| C-9 | SvitloBot, by students in Ukraine, reports the power as off after a few minutes without a signal, and its rules say lost internet can be read the same way | README | svitlobot.in.ua, /faq and /rules, read 2026-12-29 | verified | 2026-12-29 |
| C-10 | They took light in Lagos at 15:03 on 29 December, and the agent had noticed by 15:03 | post, film | E-009 | verified: a real phone and a real cut, recorded by the test home | 2026-12-29 |
| C-11 | The silence woke the agent at 17:28:43, after it last heard from the device at 17:26:07, and the true times filled in: off at 17:26:07, back at 17:28:46 | film | E-010, on the test Sprite with a pretend charger, and labelled so in the film | verified | 2026-12-29 |
| C-17 | The agent knew of the 15:03 cut 2.6 seconds after the phone saw it | README | E-009 | verified | 2026-12-29 |
| C-16 | Cuts are filed in the household's own Box | film | E-005: the list of cuts, which the film shows as it was at 16:32 | verified | 2026-12-29 |
| C-12 | Finished days are filed in Box | README, which says it hasn't happened yet | E-005 shows the list of cuts and raw readings; no finished day has been filed yet | unverified: check after the first midnight | 2026-12-29 |
| C-13 | On five made-up days with three cuts, a five-minute silence rule invents 2 and misses 2; this agent neither, leaving 180 minutes blank | README | `npm run compare`, test/compare.test.mjs | verified | 2026-12-29 |
| C-14 | In Great Britain, more than four cuts of three hours or more in a year could bring an extra £100, if the home claims | README | ofgem.gov.uk page linked there, read today | verified | 2026-12-29 |
| C-15 | power-cut-alarm says "If the phone dies, so does the alarm." | README | its README, read today | verified | 2026-12-29 |
| C-3 | A phone in a wall socket at home reports to the agent | public page | E-004 | qualified: about six minutes so far, start and end of the cut not seen | 2026-12-29 |

## Proofs
| # | Date | What | Proof |
|---|---|---|---|
| E-010 | 2026-12-29 | A visitor's plug filmed from both ends: pulled, seen on the public page 2.2 s later, silent, the sleeping agent woken by the silence, true times filled in. Pretend charger, real silence | docs/evidence/E-010-film-run.txt |
| E-009 | 2026-12-29 | A real power cut, seen as it began: off at 15:03:08 WAT, noticed at 15:03:11, reported by a real phone until 15:05. The page then left the front, so what follows isn't known yet | docs/evidence/E-009-real-cut.txt, every reading, copied from the agent's database |
| E-001 | 2026-12-29 | Record rules, refusals, resends, wrong clocks, alarm | `npm test`: 19 of 19 |
| E-007 | 2026-12-29 | Company messages read by a free model on the test Sprite in 2.6 to 3.8 s: exact quotes, times compared by the agent's own code, an instruction hidden in a message ignored. The two fallback models only answered "busy", so a real answer from them is unverified | docs/evidence/E-007-claims.txt, `npm test`: 65 of 65 |
| E-008 | 2026-12-29 | The device page loses no reading when sends overlap, and a short absence isn't reported as silence. Both failed before the fix | `test/device.test.mjs`, 3 of 3 |
| E-006 | 2026-12-29 | A visitor's device goes silent: the agent sleeps, is woken by the silence about 2½ minutes later, fills in the times on return, and deletes everything on request. Pretend charger, real silence | docs/evidence/E-006-visitor.txt |
| E-005 | 2026-12-29 | The agent files in Box through the Fly connector: a new file, an update, and the real home's record, each downloaded again and identical | docs/evidence/E-005-box.txt |
| E-004 | 2026-12-29 | A real phone at the real home reported a real cut over mobile data, 10:08 to 10:14 WAT, then the page was hidden and the record said "not recorded" | the real home's record on the Sprite |
| E-003 | 2026-12-29 | Filing rules: sent once, new version on change, no second copy, recovers from refusals, limits and a binned folder. **Stand-in for Box, not Box itself** | `npm test`: 46 of 46, together with E-001 and the visitor records |
| E-002 | 2026-12-29 | Wifi and power die together: silence wakes the agent, then the true times fill in | docs/evidence/E-002-silence.txt |
