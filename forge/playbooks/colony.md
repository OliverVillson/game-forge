# Playbook: colony and village builder (small)

The player places buildings and assigns a handful of workers who gather,
produce and consume resources over days and seasons.


## Default camera
Default camera: **isometric**. An isometric map (IsoLayer, 32x16 diamonds) the player drag-pans; buildings and settlers depth-sort by row. The brief may choose another camera; then follow the brief and `docs/house-style.md` section 5.

## Typical core loop
assign workers -> gather resources -> build/upgrade -> population grows -> new needs -> survive a pressure (winter, raids, decay)

## Systems that fit
- **Resources**: 3-5 (food, wood, stone, coin...).
- **Workers/needs**: each worker eats, sleeps, works a job; morale optional.
- **Buildings**: produce or store; placement on a grid; build costs.
- **Pressure**: seasonal food shortage or periodic event that tests the economy.
- **Growth**: new workers arrive when housing and food allow.

## Pacing
5-8 building types in v1. First new worker by day 3. One pressure event per 7-10 days.

## Pitfalls
NPC pathfinding bugs (use the kit's findPath and keep maps small); runaway
populations (cap by housing); invisible state (show resource flows as popups).
Invariants: no negative resources, no worker stuck without a job state for more than a day.
