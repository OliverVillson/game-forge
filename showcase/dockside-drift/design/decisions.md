# Decisions (append-only, one dated line each)

- 2026-11-29: The game lives in `showcase/dockside-drift/` because `games/` is gitignored; it is a hand-built showcase of the kit, not a forge pipeline run.
- 2026-11-29: All art is drawn in code at startup (canvas pixel painting in `src/game/view/art/`), as the brief asked for no external assets. So `public/assets/manifest.json` is empty and the `tex()` placeholder path is not used.
- 2026-11-29: All sound is WebAudio synthesis in `src/game/view/audio.ts` (music scheduler with day / night / tense / menu moods, plus effects), not the kit's `sfx`.
- 2026-11-29: Tuning numbers live in `src/game/sim/data.ts` (typed tables for cargo, places, ships, modules, research, events) instead of `design/numbers.json`, because most of them are structured content rather than single numbers.
- 2026-11-29: The kit's `main.ts` always opens its simple title scene. `src/game/view/boot.ts` starts alongside it, stops it and opens the game's own animated menu (Continue / New Game / Settings). Test mode keeps the kit flow straight into the port.
- 2026-11-29: One in-game day runs 06:00 to 02:00 at 5 ticks a second, so a day is 4 real minutes at 1x speed. Ending the day early skips to the next morning.
- 2026-11-29: Contract payouts were scaled to 0.75x after a balance run: days 1 to 3 now earn about ₡300 to ₡800 net and a second ship is affordable on day 4 or 5.
- 2026-11-29: UI objects inside scroll-factor-0 containers are also pinned to scroll factor 0 (`pinUi`), because Phaser hit-tests children with their own scroll factor and the port camera scrolls.
- 2026-11-29: The R&D Lab costs ₡800 (not ₡1,000) so a player who buys the tutorial's first upgrade can still build it on day 2.
