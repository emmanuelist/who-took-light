# Who Took Light

**When the power goes, your router goes with it. This agent lives somewhere else, so it still notices.**

[![test](https://github.com/emmanuelist/who-took-light/actions/workflows/test.yml/badge.svg)](https://github.com/emmanuelist/who-took-light/actions/workflows/test.yml)

[Live page](https://whotooklight-caqt3.sprites.app) · [Film](https://x.com/emmanuelcesc/status/2137960775620940284) · [Proof](#proof) · [How it decides](#how-it-decides) · [What it can't do](#what-it-cant-do) · [Run it yourself](#run-it-yourself)

![A flat block at night. The headline says They've taken light, power off since 15:03. One window, the current hour, is lit by a candle.](docs/images/cut.png)

*A minute after a real cut in Lagos on 29 December 2026, drawn from the test home's readings that day. Shutters are hours nobody was watching.*

## At a glance

| | |
|---|---|
| **What it is** | An agent that notices power cuts from outside the home, keeps an honest record of them, and drafts the complaint |
| **Who it's for** | Anyone whose power goes off, and who may one day have to show when |
| **Made for** | [Fly.io Hack-mas 2026](https://fly.io/hackmas/). The first commit is from 29 December 2026 |
| **Runs on** | A Fly.io Sprite, which sleeps between readings |
| **Sprites connectors** | **Box**, for the household's own copy of the record, and a **Custom API** connector to OpenRouter |
| **AI model** | Free models only, for one job: finding the claims in a company's message. It works without one |
| **Try it** | On the [live page](https://whotooklight-caqt3.sprites.app), with your own charger. No account, no power cut needed |
| **If the live page is offline** | Watch the [film](https://x.com/emmanuelcesc/status/2137960775620940284), read the [real cut's readings](docs/evidence/E-009-real-cut.txt), or [run it yourself](#run-it-yourself) |

## Why

"They've taken light" is what people say in Lagos when the electricity goes. Most homes then have only their memory of it: when it went, when it came back, how often it happens. The things that could have kept a record, like the router and the smart plug, lost power too.

That record can matter. In Great Britain, a home cut off more than four times in a year, for at least three hours each time, [could get an extra £100](https://www.ofgem.gov.uk/information-consumers/check-if-you-can-get-payment-power-cut), but it has to make the claim itself.

So the watcher shouldn't live in the house. An old phone stays plugged into a wall socket and tells an agent on a [Fly.io Sprite](https://fly.io/sprites) whether it's charging. If the socket goes dead, the phone says so. If the whole home goes silent, **the silence is what wakes the agent**.

```mermaid
flowchart LR
  P["Old phone in a wall socket<br/>at home"] -- "charging, or not" --> S["Agent on a Fly.io Sprite<br/>somewhere else"]
  S -- "sets an alarm, then sleeps" --> A(["Next reading is late"])
  A -- "the silence wakes it" --> S
  S -- "Box connector" --> B["The household's own Box"]
  S -- "Custom API connector" --> M["Free AI model<br/>finds the company's claims"]
  S --> W["Public page, record and letter"]
```

## See it for yourself

[![A phone says Power off. Beside it, that phone's public page says Power's out, with a candle in the current hour's window.](docs/images/both-ends.jpg)](https://x.com/emmanuelcesc/status/2137960775620940284)

*From the [film](https://x.com/emmanuelcesc/status/2137960775620940284): a visitor's phone, and the page the agent serves for it. A real run on a Sprite, with a pretend charger.*

1. **Open the [live page](https://whotooklight-caqt3.sprites.app).** It's a real home in Lagos. Each window in the building is one hour: lit, dark, or shuttered when nobody was watching.
2. **Press "Try your own plug"** on a laptop or Android phone in Chrome, Edge or Samsung Internet. Pull your charger and your window goes dark.
3. **Let the agent watch your device**, then close the page, and any other page of this site, for three minutes. Come back and see when it noticed you were gone. Your readings are deleted within 24 hours, or as soon as you ask.
4. **Press "Write the complaint"** and paste what the electricity company said. The agent puts their times next to the record.

You can check the record without trusting this page:

```sh
curl -s https://whotooklight-caqt3.sprites.app/api/record
```

## What the agent does

| | |
|---|---|
| **Notices** | After each reading it puts its own Sprite to sleep, with an alarm set for when the next reading is overdue. A reading in time wakes it early. If none comes, the alarm does. |
| **Records** | Power on, power off, or not recorded. When the phone reconnects, the times it saved fill in what really happened. |
| **Files** | The list of cuts goes to the household's own Box account, so there's a copy the agent can't delete. Each finished day is meant to follow, with the raw readings behind it. That part is built and tested, but no full day had gone through by 29 December. |
| **Compares** | It reads what the electricity company said, holds it against the record, and drafts a letter to check, change and send. |

## How it decides

- **It never guesses.** An hour nobody watched is "not recorded". It is never counted as a cut.
- **An end nobody saw is "at least".** If the power came back while the phone was off, the letter says "at least 2 h", rounded down.
- **The rules set the facts, not an AI.** They're in [`agent/record.mjs`](agent/record.mjs). A model is only used to find the claims in the company's message, and it has to quote them word for word. A quote that isn't in the message is thrown away.
- **Corrections don't replace a filed day.** If late readings change it, the corrected copy goes in beside the first.

## What's different here

Watching the power with an old phone on a charger is not a new idea. In Ukraine, [SvitloBot](https://svitlobot.in.ua/), a volunteer project by students, does it for whole neighbourhoods. After a few minutes without a signal it reports the power as off, and [its rules](https://svitlobot.in.ua/rules) say that a phone losing its internet can be read the same way. That's a sensible choice for a fast warning.

There are phone apps too. [power-cut-alarm](https://github.com/moseteyt/power-cut-alarm) and [Flockle](https://github.com/bennymamo/PowerOutageMonitor) turn an old Android phone into a good alarm, with a siren or messages. But the watcher and the record live in that phone. In power-cut-alarm's own words, "If the phone dies, so does the alarm." Here, the phone going silent is what wakes the agent.

This agent is built for a record you can argue with, so unlike a silence rule, it doesn't fill the blanks. Silence is "not recorded" until the phone comes back and fills in what really happened. A time the company gives is only called wrong if somebody was watching from one time to the other. Then it helps you write the letter.

`npm run compare` records the same five made-up days, with three real cuts in them, both ways:

| | Cuts invented | Cuts missed | Minutes wrongly called off | Minutes left "not recorded" |
|---|---|---|---|---|
| Five minutes of silence means the power is off | 2 | 2 | 303 | 0 |
| This agent | 0 | 0 | 0 | 180 |

The last column is the price: when nobody is watching, it leaves a blank.

## Built on Sprites

| Part | Used for | Code |
|---|---|---|
| Suspend with a wake time | The alarm. A sleeping agent is woken by something *not* happening | [`agent/alarm.mjs`](agent/alarm.mjs) |
| A disk that survives sleep | The record, in SQLite | [`agent/store.mjs`](agent/store.mjs) |
| Automations | A second look every 15 minutes, in case an alarm is ever lost | [`scripts/deploy.sh`](scripts/deploy.sh) |
| **Box connector** | Day sheets, raw readings and the list of cuts | [`agent/box.mjs`](agent/box.mjs), [`agent/filing.mjs`](agent/filing.mjs) |
| **Custom API connector** (OpenRouter) | Free AI models that read the company's message | [`agent/reader.mjs`](agent/reader.mjs) |

The Box and OpenRouter keys never touch the Sprite: the connectors hold them.

## Proof

| Claim | Evidence |
|---|---|
| A real power cut in Lagos: a real phone saw the socket die at 15:03:08, and the agent knew 2.6 seconds later | [E-009](docs/evidence/E-009-real-cut.txt) |
| Power and internet cut together: the silence woke the agent after about two and a half minutes, and the start and end times filled in later were within 15 milliseconds. A real Sprite, with a pretend charger | [E-002](docs/evidence/E-002-silence.txt) |
| A plug pulled, then silence: the sleeping agent was woken by it, and the true times filled in. Filmed from both ends, with a pretend charger | [E-010](docs/evidence/E-010-film-run.txt) |
| Files in Box match what the agent sent, byte for byte | [E-005](docs/evidence/E-005-box.txt) |
| A visitor leaves, the agent notices, and everything is deleted on request | [E-006](docs/evidence/E-006-visitor.txt) |
| A free model quotes the company's message exactly, and ignores an instruction hidden in it | [E-007](docs/evidence/E-007-claims.txt) |

Everything claimed here, with what's proven and what isn't, is in [docs/EVIDENCE.md](docs/EVIDENCE.md).

## What it can't do

- It has watched one real home, and only for short periods so far.
- The phone at home needs Chrome, Edge or Samsung Internet. Safari and current Firefox can't read the charger.
- The page must stay open in front. Chrome stops updating the charger on a hidden page, so that time is "not recorded".
- The socket must have no inverter or generator behind it, or the phone never sees the cut.
- A tripped breaker or a loose plug looks the same as a cut in the street.
- It can't say why the power went off, and it doesn't get anyone paid. It keeps the record, and you send the letter.
- Free AI models can be busy. A simple word-reader for plain English then takes over, and the page says so.

## Run it yourself

Node 26, no packages to install.

```sh
npm test                                   # 77 tests, no keys, no network
npm run compare                            # the comparison above

mkdir -p data && openssl rand -hex 24 > data/key
echo '{"place":"My home","tz":"Europe/London","promise":null,"words":{"on":"Power’s back.","off":"Power’s out.","lang":"en"}}' > data/home.json
npm start                                  # then open http://localhost:8080
```

Open `http://localhost:8080/home#` followed by your key on the device that will watch the socket. To run it for real, put `key` and `home.json` in a folder and use `scripts/deploy.sh <sprite> <folder>`.

## How AI was used

Claude Code wrote the code, tests and documentation, directed by the builder, who also tested it on a real phone in a real socket. While running, the agent uses a free AI model for one job: finding the claims in a company's message. The demo film's narrator is a computer voice, [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).

Fonts: Big Shoulders and Alegreya Sans, under the SIL Open Font License ([licences](web/fonts)).
