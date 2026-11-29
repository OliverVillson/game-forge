# Playbook: factory and automation (small)

The player builds production chains on a grid: extractors, conveyors or
transfers, machines, and a sink that pays.

## Typical core loop
place extractor -> route items -> machine converts -> deliver for money/research -> unlock new machines -> bigger chains

## Systems that fit
- **Grid placement** with rotation; ticks move items one cell at a time.
- **Recipes**: 4-8 in v1, chains up to 3 steps.
- **Research/unlocks** bought with output.
- **Throughput feedback**: items per minute shown per machine.

## Pacing
First delivery within 1 real minute. Each unlock tier needs ~3x the output of the last.

## Pitfalls
Simulating too many items per tick (keep caps); deadlocks (machines must show "blocked");
bot for soak should place a scripted known-good layout, then expand.
