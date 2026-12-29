# Who Took Light: build rules

When the power goes, your router goes with it. This agent lives somewhere else, so it still notices.

**Read `docs/STATE.md` first.** It is the current truth.

## Layout
```
agent/    the agent on the Sprite: record rules, storage, alarm, filing, visitors, claims and the model that reads them, server
web/      the public page (index.html, words.js, app.js, facade.js), the home device page (home.html, home.js) and the visitor page (plug.html, plug.js)
test/     node --test
scripts/  deploy.sh
docs/     STATE, PLAN, DECISIONS, EVIDENCE, CONTEXT, RUNOFSHOW
internal/ private, never committed
```
Node 26, no dependencies. `npm run check` · `npm test` · `npm start` · `scripts/deploy.sh <sprite>`

## Rules
1. **No made-up readings.** Every value on the page comes from the record or from the visitor's own plug. A simulation always says it is one. Never send test readings to the real home's Sprite: use the test Sprite.
2. **Never guess.** Power on, power off, or not recorded. An end nobody saw is "at least", never a time.
3. **The rules in `agent/record.mjs` decide the facts.** An AI model may read, compare and write. It never sets a time or a state.
4. **Verify every API call** against the docs or a real call before writing it. If it can't be verified, stop and say so.
5. **Tests cover failures**, not only the happy path. `npm run check` and `npm test` are green before anything is deployed.
6. **Nothing private is committed.** Keys live in `~/data` on the Sprite and in `internal/`. The guard in `.githooks` blocks the rest; never bypass it.
7. **Never cut scope silently.** Cuts are the builder's call and go in `docs/DECISIONS.md`.
8. **No dead ends.** Every button works, every failure says what happened and what to do.
9. Words on screen are plain. Never claim to be first, never say money is owed, never quote users or uptime we don't have.
10. Screens are rendered and looked at, at 375 and 1440, in every state, before they are called done. Motion respects reduced-motion and stays under three flashes a second.

## Where things live
| Concern | File |
|---|---|
| Current truth | docs/STATE.md |
| Time left | the clock line at session start |
| Milestones and work items | docs/PLAN.md |
| Why we chose what we chose | docs/DECISIONS.md (append-only) |
| Proof, and every public claim it backs | docs/EVIDENCE.md |
| Facts about Fly, browsers and connectors, and traps | docs/CONTEXT.md. Read before touching an integration |
| Demo script | docs/RUNOFSHOW.md |

## Operating protocol
- **Start:** read docs/STATE.md and the clock line, then the open items for the current milestone and the last 3 decisions. Say the next action before starting.
- **Work:** one item at a time, in small changes to main that pass the checks.
- **Before publishing** anything: every factual sentence has a `verified` row in docs/EVIDENCE.md, checked again today.
- **Finish:** update EVIDENCE, DECISIONS, CONTEXT and PLAN, then rewrite STATE.
- **Truth rule:** if it wasn't checked this session, write "unverified".
