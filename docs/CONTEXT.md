# Context
Checked facts about what this depends on.

## Sprites 2 (checked on our own Sprites, 2026-12-29)
- `sprite-env suspend --wake-after <ms>` works from inside a Sprite. The process carries on where it was.
- Idle timeout is 10 s at the lowest, 30 s by default. A running service does not keep a Sprite awake; an open request does.
- `sprite-env automation create NAME --cron ... --exec --after sleep_if_woken -- cmd` runs on a schedule. One minute at most.
- Free plan: 3 Sprites, $1 of credit without a card, expiring 7 days after sign-up. $5 a month with a card. No hard spending cap past that.
- New Sprites are private. `fly sprites config update -s NAME --url-auth public` opens the `http` service.

## Connectors (list read from our account, 2026-12-29)
- Called at `http://sprite.internal/v1/gateway/<provider>/<id>/<path>` with no key. `sprite-env connectors find NAME` prints the address.
- Box is `available` (OAuth, scope `root_readwrite`, api.box.com). Connected 2026-12-29 for both `whotooklight` Sprites, free Box plan. The gateway takes 32 MB per request.
- `GET http://sprite.internal/v1/gateway/list` returns `available`, `restricted` and `connections`; add `?provider=box` for that provider's notes, which work before it is connected. Fly's note for Box: "Use /2.0 for the Box API and /upload for direct uploads on this connection URL." Uploads go to `/upload/files/content`, new versions to `/upload/files/<id>/content`: both verified, E-005.
- Box through the gateway cannot delete or share. Access covers the whole account, not one folder. In an upload, `attributes` must come before `file`.
- OpenRouter is **not** offered as a ready connector on this account, although the docs describe it. It is connected as a Custom API with base `https://openrouter.ai/api/v1`, for both `whotooklight` Sprites; `/key` and `/chat/completions` answer through the gateway. First try, 2026-12-29 13:20 WAT: `nvidia/nemotron-3.5-super-vl:free` read a sample message correctly in 9.7 s at cost 0; GLM 5.3, Intellect 4 and Gemma 4 31B answered 429, busy. **One free model is not enough: always have several to fall back on.** Free models: 20 requests a minute, 50 a day with under 10 credits ever bought (OpenRouter limits page, 2026-12-29). Claude, Anthropic, OpenAI, Gemini, Ollama and others are.

## Browsers
- `navigator.getBattery()`: Chrome, Edge, Samsung Internet, over HTTPS. Not Safari or current Firefox.
- Chrome stops updating the charger while a tab is hidden, so a hidden page is "not recorded".

## Traps
- Files sent with `fly sprites exec --file` arrive owned by root and keep their mode: read them with sudo.
- An empty key file would have let anyone in. The server refuses a key shorter than 24 characters.
- An element `id` becomes a global: the page's `#record` section and a data block with the same id clashed.
