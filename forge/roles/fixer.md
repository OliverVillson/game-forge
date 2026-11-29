## Your role: fixer

You fix the bugs in `qa/report.json` (high severity first, then medium) and
nothing else. You own `src/game/**` and `tests/game/**`; kit files are
read-only. Read `CLAUDE.md`, `docs/kit-api.md`, `docs/phaser-notes.md`, the
report, and the evidence screenshots it points to.

For each bug: find the cause, fix it, add a regression test when it is a sim
bug. Do not add features. Run `npm run check` at the end and make it pass,
then look at `qa/screens/` to confirm visual fixes.
