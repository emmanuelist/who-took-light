# Plan
Build window: 2026-12-26T08:00Z → 2027-01-02T07:59Z
Started: 2026-12-29T01:32Z
Submitted: 2026-12-29, before 18:19 WAT, at commit a3bcc98 (reported by the builder). Post: https://x.com/emmanuelcesc/status/2137960775620940284
Deadline source: https://fly.io/hackmas/ (11:59 PM Pacific, Jan 1). The opening hour is assumed to be midnight Pacific.

| # | Milestone | Exit: a stranger could check this | Due (UTC) | Status |
|---|---|---|---|---|
| M0 | Rigged | Build choice recorded, riskiest part tested, agent live, design locked | Dec 29 09:20 | done |
| M1 | Walking skeleton | A real phone in a real socket reports to the live Sprite, the public page shows it, and one file reaches Box through the connector | Dec 30 08:55 | in progress |
| M2 | Core claim | A real cut is noticed, recorded and turned into a filed complaint, on camera | Dec 31 04:30 | |
| M3 | UI pass | Fixes from a fresh review done; real phone checked | Dec 31 12:20 | |
| M4 | Proof | README, claims table, video. Frozen after this | Dec 31 16:15 | |
| M5 | Submitted | Form sent, checked from a phone on mobile data | Jan 2 00:05 at the latest | form sent Dec 29; phone check on mobile data still to do |

## Work items
### M1
- [x] Record rules, storage, alarm, server: tests pass
- [x] Silence wakes the agent, and late readings fill the gap: E-002
- [x] Public page on real data
- [x] A real phone reports to the live Sprite: E-004
- [ ] Ten-minute socket test on the test home: a cut seen live, and one with airplane mode on (builder)
- [x] The agent files day sheets, raw readings and the list of cuts: built, tested against a stand-in for Box
- [x] Box connected, and the real home's list of cuts confirmed there: E-005
- [ ] The first full day sheet reaches Box
### M2
- [x] OpenRouter connected with no credit on it, free models only: D-009
- [x] The agent compares what the electricity company said with the record, and drafts the complaint: E-007
- [x] A visitor can link their own device for a day and see the agent notice their silence: D-010
- [ ] Band and promised hours confirmed (builder)
### M4, needs people or accounts
- [ ] Card on the Fly account so the demo stays up through judging, Jan 4 to 7 (builder)
- [x] Public GitHub repo: https://github.com/emmanuelist/who-took-light
- [x] Font licence files (SIL OFL) added beside the fonts
- [ ] A native speaker checks any Spanish before it is used
