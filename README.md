# Game Forge

A local "Lovable for games": fill in a game brief, drop in a few reference
pictures, and Game Forge builds a complete, original pixel art simulation game
by driving **your own signed-in Claude Code CLI** (command line interface) in
headless mode. Runs use your Claude subscription, not API credits.

Personal tool. Run it on your own computer only.

## What's inside

| Folder | What it is |
|---|---|
| `kit/` | The **sim kit**: a hand-built Phaser 3 + TypeScript starter that every game is copied from. Simulation logic is plain code separate from drawing, so tests can fast-forward 30 in-game days in a second. Includes a pixel font, UI widgets, desk-sim pieces (documents, stamps, rulebook, ledger), save/load, procedural sound, a test hook, and six checks. `examples/tiny-plot` is a small sample farm game. |
| `pixel-mcp/` | **pixel-mcp**, our own pixel art tool server. MCP (Model Context Protocol) is the standard way to plug extra tools into Claude Code. Agents draw sprites as text grids of palette colours; the tools enforce the palette, render PNGs, make animation frames, palette swaps, layered characters, autotiles, contact sheets and style checks. Free and local. |
| `forge/` | The **harness**: the pipeline (a fixed state machine), the role instructions for each agent, genre playbooks, the brief template, the command line, and the local web app. |
| `games/` | Your generated games (not committed). Each is its own git repo with one commit per finished step. |

## Setup (once)

Needs: Node 20+, git, and Claude Code installed and signed in with your Claude plan
(run `claude` once and use `/login`).

```bash
git clone https://github.com/OliverVillson/game-forge.git
cd game-forge
npm install
npm run setup            # installs kit packages + Chromium, runs the kit's checks
npm run setup -- --check-claude   # optional: also tests one tiny headless claude call
```

Desktop export (optional): install Rust from https://rustup.rs (on macOS also
`xcode-select --install`). Tauri (a tool that wraps a web game in a small native
app) then builds a `.app`/`.dmg` on Mac, an installer on Windows, or an AppImage
on Linux. It builds for the computer you run it on.

## Use it

```bash
npm start                # opens the web app at http://localhost:4321
```

1. **New game**: write the pitch (only required field), optionally fill the
   other fields, drop reference pictures and say what to take from each.
2. Pick a preset (Fast, Balanced, Best) or set the model and effort per stage.
   Effort is how much Claude thinks before answering: low, medium, high, xhigh
   (extra high), max.
3. **Build my game**. It runs straight through, usually 30 to 120 minutes
   depending on preset. The left side shows the live log; the right side shows
   the game (once the core loop works), the design doc, the art, QA results and
   every agent run.
4. Afterwards, type changes in the chat box ("add rain that slows crops").
   Each edit runs the checks again so the game never ends up broken.
5. **Export web** gives a zip for itch.io; **Export desktop** builds a Tauri app.

Command line equivalent:

```bash
npm run forge -- new forge/examples/night-market.md --preset fast --refs my-ref.png
npm run forge -- resume <game-id>
npm run forge -- edit <game-id> "make the shop panel bigger"
npm run forge -- export <game-id> --desktop
npm run forge -- list
```

Play a game directly: `cd games/<id> && npm run dev`.

## How a build works

```
brief + pictures
  -> designer        design/gdd.md, design/numbers.json
  -> art director    palette, art/style-guide.md, art/asset-list.json
  -> planner         plan/milestones.json (4-8 milestones)
  -> engineer, one milestone at a time  ||  sprite artist (pixel-mcp) + art review
       each milestone must pass: kitlock, typecheck, test, soak, build, boot
  -> playtester (plays it in headless Chromium, looks at screenshots) <-> fixer
  -> polish pass ("juice": sounds, popups, shakes)
  -> export
```

Each agent is one `claude -p` run with its own role file
(`--append-system-prompt-file`), model, effort, tool allowlist
(`--allowedTools` with `--permission-mode dontAsk`, so nothing waits for a
person and nothing outside the allowlist runs), and a JSON summary enforced by
`--json-schema`. Kit files are read-only to agents (denied in the tool rules and
verified by the `kitlock` check). Stop any time; **Resume** continues from the
last finished step.

## Usage limits

Builds share your plan's usage limits with your normal Claude use. Game Forge
runs one build at a time with at most 2 agents at once, and shows how many runs
and minutes each game used. Use the Fast preset for experiments.

## Settings via environment variables

| Variable | Default | Meaning |
|---|---|---|
| `FORGE_PORT` | 4321 | Web app port (always bound to 127.0.0.1) |
| `FORGE_GAMES_DIR` | `./games` | Where games are created |
| `FORGE_CLAUDE` | `claude` | Path to the Claude Code command |
| `FORGE_ALLOW_API_KEY` | unset | By default `ANTHROPIC_API_KEY` is removed for agent runs so they use your subscription |
| `PW_CHROMIUM_PATH` | unset | Use a specific Chromium for checks |

## Tests

```bash
npm test                 # pixel-mcp and harness tests
cd kit && npm run check  # the kit and its sample game
```
