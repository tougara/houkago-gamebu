# ボドキングダム (BODO KINGDOM)

Independent, unofficial fan-made deck-building browser game for 2–4 participants. Uses the existing user-provided Bodojan characters; all layouts, UI and Japanese explanations are original. Gameplay references the second edition base game's public rules: https://www.riograndegames.com/wp-content/uploads/2016/09/Dominion2E.pdf .

- 7 basic + 26 kingdom types. Six curated kingdom sets, random selection, custom 10-card subsets.
- Shared deterministic rules engine used in CPU/local and server-authoritative online mode.
- All card choices, nested action resolution, protections, supply counts, discard reshuffle, score and tie rules.
- In-browser CPU session persistence; online room code, authentication, host configuration, resume, CPU fill, turn validation, masked opponent hands, alternate rematch first player. Room expiry after three hours without a state-changing action.
- Responsive compact desktop/portrait/landscape boards; color, character, type, cost, stock, effect summary and full details.
- No purchased currency, no payment, no official art/logos, no external audio or network dependencies for CPU mode.

## Validation
From repository root:
```
node --test tests/core-deck.test.mjs
# With Playwright installed and its Chromium available:
node tests/core-deck-browser.mjs
```
Browser script serves a local mock Durable Object storage and exercises the real Worker request handler. It checks ten viewport sizes and two browser contexts, including a CPU match, purchase, resume, host/join/turn sync. For bundled Chromium, set CORE_CHROMIUM_PATH. Screenshots are optional via CORE_SCREENSHOTS (existing folder).

The online backend is a dedicated Worker, `core-deck-api`, not the existing shared game API. Workflow `deploy-core-deck.yml` deploys only this backend. The game lives at `/games/core-deck/` independently of the main game list.
