# Playbook: desk and inspection sim

The player sits at a desk and processes a queue of cases (documents, people,
parcels, claims) against rules that change each day, under time pressure, with
consequences recorded in an end-of-day ledger.


## Default camera
Default camera: **first-person desk view**. A single fixed screen: a dim booth window at the top showing who is waiting, the lamp-lit desk below with papers the player drags. Drawers hold the rulebook and ledger. The brief may choose another camera; then follow the brief and `docs/house-style.md` section 5.

## Typical core loop
next case arrives -> inspect documents against today's rules -> find discrepancies -> approve/deny (stamp) -> consequence -> repeat until shift ends -> ledger: income, penalties, expenses -> next day with new rules

## Systems that fit (pick 3-6)
- **Case generator**: builds each case from seeded RNG with a chosen chance of 0-3 discrepancies (wrong date, mismatched name, missing stamp, forbidden item). The sim knows the correct answer.
- **Rulebook**: active rules per day; new rules added on a schedule (day 1: 1 rule, then +1 every day or two).
- **Scoring/economy**: pay per correct case, penalty per mistake (first mistakes are warnings), daily expenses (rent, food, heat) the player must cover.
- **Time pressure**: shift length in game minutes; each case takes time to inspect.
- **Story/choices**: occasional special cases with moral choices that change state flags and later events. Keep to 3-6 in v1.
- **Tools**: inspect mode (click two fields to compare), magnifier, upgrades that speed up work.

## Pacing numbers that work
- Shift of 6-10 real minutes at 1x is classic; for v1 use 2-4 minutes.
- Day 1: ~5-8 cases with one rule; by day 7, 4-6 rules.
- Income per correct case should just cover expenses when the player gets ~70% right, so accuracy matters.
- Discrepancy rate 30-50%.

## Screen layout pattern (480x270)
Top strip: the "window" view (who is at the booth, queue). Bottom/desk area:
DeskDocument papers the player drags, a Rulebook in a Drawer (opened with a hotkey or icon, closed by default), stamp
buttons (StampTool). End of day: Ledger widget.

## Pitfalls
- Making cases decidable only by reading tiny text: keep fields few and short (5-7px font).
- Bot for soak: the bot can read the sim's hidden correct answer with a set error rate (e.g. 20%) so progress and penalties both get exercised.
- Rules must be data (in numbers.json or a rules table), not hardcoded branches, so new days are cheap.
- Never copy existing game's countries, names, documents or story. Invent your own setting.
