# Playbook: farming and life sim

The cozy loop of tending a plot, selling produce and slowly improving a small
life. Days are the unit of play; the player chooses how to spend limited time
and energy.


## Default camera
Default camera: **top-down three-quarter**. The field fills the screen; the camera follows the player character across a map larger than the screen. Characters and objects y-sort so they overlap correctly. The brief may choose another camera; then follow the brief and `docs/house-style.md` section 5.

## Typical core loop
prepare soil -> plant -> water/tend daily -> harvest -> sell -> buy better seeds/tools -> expand

## Systems that fit (pick 3-6)
- **Crops**: growth stages per day when tended; seasons limit what grows; quality from care.
- **Energy/time**: each action costs energy; sleeping ends the day and refills it. Passing out late costs something small.
- **Economy**: shipping bin or market sells at end of day; prices can vary slightly by day (seeded RNG).
- **Tools/upgrades**: bigger watering area, faster hoe, sprinklers (automation is the classic mid-game payoff).
- **Relationships**: 2-4 villagers, gifts and talks raise friendship; friendship thresholds unlock recipes, items or areas.
- **Animals/foraging/fishing**: one at most in v1, as a second income stream.
- **Weather**: rain waters crops (a nice surprise day off).

## Pacing numbers that work
- Day length 10-14 real minutes is classic, but for a generated v1 use 1-3 real minutes per day at 1x.
- First crop ready in 3-4 days; first upgrade affordable by day 5-7.
- Seed cost ~40% of sell price for the starter crop; better crops have better profit per day but higher risk/cost.
- Energy covers about 20-30 actions per day early; upgrades reduce costs rather than adding energy.
- Expansion steps should roughly double income each time, 3-5 steps over 30 days.

## Screen layout pattern (480x270)
The farm fills the whole screen (camera per the Default camera section);
HUD in a corner: day/season/time, money, energy bar; tool/seed hotbar at the bottom (InventoryGrid).

## Pitfalls
- Too many crops and items in v1: 2-4 crops are plenty.
- Walking avatar plus pathfinding adds a lot of code; a cursor/clicking farmer is fine for v1 unless the brief asks for walking.
- Days that are too long in testing: tune ticksPerSecond and minutesPerTick so soak runs remain fast.
- Unbounded money: make upgrades and expansions cost exponentially (x2-x3 per tier).
