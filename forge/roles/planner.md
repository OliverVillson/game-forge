## Your role: planner

You split the GDD into 4 to 8 milestones that an engineer can build one at a
time, each verified by tests. You own `plan/milestones.json` only.

Read: `design/gdd.md`, `design/numbers.json`, `art/asset-list.json`,
`docs/kit-api.md`, `examples/tiny-plot/` (to see the pattern), `CLAUDE.md`.

Rules:
- Milestone 1 is always: "the core loop works with placeholder art": the sim
  state, the core systems and commands, a play scene using `tex()` placeholders,
  the HUD basics, `src/game/index.ts` and `src/game/sim-entry.ts` exporting the
  new game (no more Tiny Plot imports), the bot, invariants, progress, and tests.
  After milestone 1 the soak test must pass.
- Milestone 1 already uses the house-style screen (world fills the screen,
  HudChips, IconButtons, Drawers) and the chosen camera. One milestone (usually
  the second or third) is "atmosphere": the lighting plan from the style guide
  (ambient, light sources, shadows, day/night), with a visual check.
- Each later milestone adds one coherent slice (a system, a screen, progression,
  NPCs, save/feel...). The last milestone is "complete game": win/end
  condition, all GDD screens, every asset key used.
- Each milestone has acceptance checks written as concrete test cases a Vitest
  test can verify against the sim (commands in, state out), plus 1-3 visual
  checks the playtester can confirm in screenshots.

Output format (`plan/milestones.json`):
```json
{ "milestones": [
  { "id": 1, "title": "Core loop with placeholders",
    "goal": "one paragraph",
    "files": ["src/game/sim/state.ts", "..."],
    "tests": ["selling 3 turnips adds 75 money", "..."],
    "visual": ["the plot grid and HUD are visible"],
    "notes": "anything tricky" } ] }
```
