# Decisions
Append-only. To change one, add a new entry that supersedes it.

## D-001 · Build a power-cut watcher that lives outside the home · 2026-12-29 · accepted
**Context:** a home can't report its own outage when the router dies with the power.
**Decision:** an old phone in a wall socket reports to an agent on a Fly Sprite.
**Consequences:** depends on the Battery Status API, so the home device needs Chrome, Edge or Samsung Internet.

## D-002 · The name is Who Took Light, for any home, not one country · 2026-12-29 · accepted
The household's own phrase is the headline, with plain words under it. The promised hours are a setting.

## D-003 · Three states only: on, off, not recorded · 2026-12-29 · accepted
Silence after "power on" is not recorded. Silence after "power off" stays off while nobody has spoken. Once the home speaks again, the part nobody saw becomes not recorded and the cut is given as "at least".
**Why:** a record used in a complaint must survive someone trying to break it.

## D-004 · Silence is the alarm · 2026-12-29 · accepted
After each reading the Sprite suspends itself with a wake time set for when the next reading is overdue. A check every 15 minutes backs it up.
**Alternatives:** staying awake (costs more, and proves nothing); a one-minute schedule (wakes 1,440 times a day for no reason).
**Evidence:** E-002.

## D-005 · Let a visitor pair their own device for a day · 2026-12-29 · proposed, needs the builder's call
Today "Try your own plug" stays in the visitor's browser. Pairing would show the agent itself noticing their silence, but it stores visitors' readings for a day.

## D-006 · No example data in the product · 2026-12-29 · accepted
The public page shows the real home only. Days before recording began show as not recorded.

## D-007 · No dependencies · 2026-12-29 · accepted
Node's own server, SQLite and test runner cover everything so far. Less to break, less to audit.

## D-008 · What goes to Box, and when · 2026-12-29 · accepted
**Decision:** once a day is over, the agent files that day's sheet and the raw readings behind it. The list of all cuts is filed again whenever it changes. The day sheet carries the SHA-1 of its readings file, so the two can be checked against each other. Each home has its own folder. If late readings change a finished day, the corrected copy goes in beside the first; only the list of cuts is updated in place.
**Why:** the copy sits in the builder's own account, outside the agent, and the connector gives the agent no way to delete it. Box's free plan keeps one version per file, so a finished day is never replaced.
**Consequences:** nothing on the page says "filed" until Box has confirmed the file. An upload waiting or failing never delays a reading.

## D-009 · Free AI models only, through OpenRouter · 2026-12-29 · accepted
**Decision:** no money is spent on models. The agent uses OpenRouter's free models (IDs ending in `:free`), added to Fly as a Custom API connector.
**Consequences:** 20 requests a minute and 50 a day, so model calls start from the home's side and never from a page visit. Free models can be slow or withdrawn: the agent tries a second one, and the plain letter written from the record always works with no model at all. Names, addresses and meter numbers are never sent to a model.
**Alternatives:** Grok has no free version on OpenRouter.

## D-010 · Visitors can link their own device for a day · 2026-12-29 · accepted, settles D-005
**Decision:** from "Try your own plug", a visitor can ask the agent to watch their device. It stores power readings, battery level and their time zone for at most 24 hours in a separate file, then deletes the file. No name, email or IP address is stored, and they can delete it at once. Nothing about visitors goes to Box.
**Why:** anyone can see the agent notice their own silence in three minutes, without waiting for a power cut.
**Consequences:** at most 40 at a time. A link that was never used goes after 10 minutes, and when full, only a device silent for an hour makes room. The watch link can show a record but never change it.

## D-011 · No overnight recording is required · 2026-12-29 · accepted
The builder does not want long waits. Behaviour is shown with short tests on the test home, and the video says the socket was switched off by hand. The real home's page shows only what was really recorded, however little.

## D-012 · A free model reads the company's message; the agent's own code judges it · 2026-12-29 · accepted, amends D-009
**Decision:** on the letter screen, anyone can paste what the company told them and press a button. The model may only point at words in that message. A quote that isn't in the message is thrown away, and `agent/claims.mjs` turns the rest into times and compares them with the record.
**Why:** a model that misreads can then leave something out, but it can't invent a claim, set a time or change the record.
**Amends D-009:** a model call can now start from the public page, but only from a press, at most 40 a day and three at once. Emails, links, long numbers and names in the greeting are removed first. Other names can't be recognised reliably, so the page asks people to leave them out and says that whoever runs the model may keep the text. The agent doesn't store the message.
**Consequences:** when no model is free, a simple word-reader for plain English takes over and the page says so. A vague time ("9:15" with no morning or evening) is never guessed: the letter asks the company to say which.

## D-013 · The building has a floor for every day it was watched · 2026-12-29 · accepted
**Decision:** today gets big windows with the hour under each. Earlier days are floors below, added only once a day has been recorded. An hour seen only in part shows what was seen under a shutter that is partly down.
**Why:** on a new home, seven full days of shutters hid the few hours that mattered. Now the page starts small and honest and grows.
**Consequences:** a home watched for one day has one tall building of today, and one line saying nobody was watching before.

## D-014 · The first screen travels in one answer · 2026-12-29 · accepted
**Decision:** the agent writes the opening words into the page and puts the scripts inside it. The browser may run exactly those scripts, named by their fingerprints, and nothing else inline.
**Why:** on a slow line the building used to wait for more files and then push the page around. Now it appears with the words and nothing moves.
**Consequences:** the wording lives in one file, `web/words.js`, used by the agent and the page.

## D-015 · Fixes from a fresh review · 2026-12-29 · accepted
**Decision:** a time the company gives is called different only if somebody was watching from that time to the one on the record. Otherwise the letter gives both times and asks if it is the same cut. When the phone itself says it is leaving, the page says what was last seen and does not call it silence. The letter leads with the latest cut of a minute or more.
**Why:** a reviewer showed that "differs" could be wrong when nobody was watching in between.
**Consequences:** some messages that E-007 shows as "differs" may now read "can't be compared". The README names SvitloBot and says what this does differently.

## D-016 · The last cut keeps its candle, and the page explains itself when nobody is watching · 2026-12-29 · accepted
**Decision:** when nothing is happening now, the page tells the last cut of a minute or more, always in the past tense, and its window keeps a candle. The page says that an old phone in a socket is what reports, in every state. In the plug test, the large key to let the agent watch arrives only after the visitor has pulled the plug and put it back. The cuts can be read as plain data at `/cuts.csv`, and as a table without scripts.
**Why:** a second fresh review found that with the home's phone away, the page looked switched off.
**Consequences:** the tab icon is one window from the building: a candle, a lit room or a shutter, following the record. It is drawn once, in `web/words.js`.

## D-017 · Fixes from the benchmark · 2026-12-29 · accepted
**Decision:** while the home is quiet, the headline says what this does and the status moves to the line below. The second half of a double tap no longer skips the plug test. Naming the outage is not accepted as its cause. The builder makes the public Box link by hand, because the agent's permission lets it add files but not share or delete them.
**Why:** each of these was found by using the live page as a judge would, or by reading the nearest projects.
**Consequences:** tests and the comparison run on GitHub at every push.
**Not doing:** sirens and text messages, which phone apps already do well.

## D-018 · The film shows the product, not drawings of it · 2026-12-29 · accepted
**Decision:** the 68-second film is replaced by one of 85 seconds, made from the current page: the real cut on the whole page, a visitor's phone and its public page side by side in one real run, the record, the letter and the Box file. Only the socket, the phone's body, a shutter over the closed screen and the Box folder are drawn, and the labels say so.
**Why:** the builder felt the first film undersold the work. It never showed the whole page once.
**Consequences:** every spoken line is also on screen, for people watching without sound. If a public Box link is made, the drawn folder can be swapped for the real page.

## D-019 · A home silent for over a week is still a known home · 2026-12-29 · accepted
**Decision:** when the last week holds no readings, the page reads the older record, and says when the home was last heard with a date and the number of days. It used to say "No readings yet", which was false.
**Why:** the entry may stand untouched until the results, so the page was checked one, four and eight days ahead.

## D-020 · No card on the Fly account · 2026-12-29 · accepted
**Decision:** the builder chose not to add a card. Fly's free credit ends seven days after sign-up, so the live page may stop before the results.
**Consequences:** the README links the film, the real cut's readings and the steps to run it, so the claim can still be checked without the live page.
