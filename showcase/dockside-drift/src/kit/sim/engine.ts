/**
 * The simulation engine. A game is described by a GameDefinition: how to make
 * the starting state, which systems run every tick, and which commands the
 * player (or a test bot) can send. The engine owns the clock, the RNG and the
 * event list. It never imports Phaser, so it runs in Node for tests and soak.
 */
import { createRng, type Rng } from './rng';
import { clockInfo, createClock, DEFAULT_CLOCK, type ClockConfig, type ClockInfo, type ClockState } from './clock';

/** Every command is a plain object with a string `type`. */
export interface Command {
  type: string;
  [key: string]: unknown;
}

/** Something that happened, for the view (sounds, popups) and for tests. */
export interface GameEvent {
  type: string;
  tick: number;
  [key: string]: unknown;
}

export interface Ctx<S> {
  state: S;
  rng: Rng;
  clock: ClockInfo;
  tick: number;
  /** Record an event (drained by the view each frame). */
  emit(type: string, data?: Record<string, unknown>): void;
  /** Jump to the start of the next day (e.g. the player sleeps). */
  endDay(): void;
}

export interface System<S> {
  name: string;
  /** Runs every tick. */
  onTick?(ctx: Ctx<S>): void;
  /** Runs once when a new day starts (after the clock rolls over). */
  onDayStart?(ctx: Ctx<S>): void;
  /** Runs once at the end of a day, before the rollover. */
  onDayEnd?(ctx: Ctx<S>): void;
  /** Runs when the hour changes. */
  onHour?(ctx: Ctx<S>): void;
}

export type CommandResult = { ok: true } | { ok: false; error: string };

/**
 * Command handler: change state and return nothing for success, or a string
 * explaining why the command was refused ("not enough money").
 */
export type CommandHandler<S, C extends Command = Command> = (ctx: Ctx<S>, cmd: C) => string | void;

export interface Invariant<S> {
  name: string;
  /** Return true when the rule holds. */
  check(state: S, clock: ClockInfo): boolean;
}

export interface GameDefinition<S> {
  name: string;
  clock?: Partial<ClockConfig>;
  /** Sim ticks per real second at 1x speed. */
  ticksPerSecond?: number;
  createState(rng: Rng): S;
  systems: System<S>[];
  commands: Record<string, CommandHandler<S, any>>;
  /** Rules that must always hold; checked by the soak test. */
  invariants?: Invariant<S>[];
  /** Numbers to chart per day in the soak report (money, items...). */
  metrics?(state: S, clock: ClockInfo): Record<string, number>;
  /** One number that should rise as the player progresses (soak fails if it never rises). */
  progress?(state: S): number;
  /** A simple bot that plays the game for the soak test. Called once per game hour. */
  bot?(state: S, clock: ClockInfo, rng: Rng): Command[];
}

export interface SaveData<S> {
  version: 1;
  game: string;
  state: S;
  clock: ClockState;
  tick: number;
  rng: number;
}

export class Simulation<S> {
  readonly def: GameDefinition<S>;
  readonly clockConfig: ClockConfig;
  readonly ticksPerSecond: number;
  state: S;
  clockState: ClockState;
  tick = 0;
  rng: Rng;
  /** Events since the last drain. */
  private events: GameEvent[] = [];
  private listeners: ((e: GameEvent) => void)[] = [];

  constructor(def: GameDefinition<S>, seed = 12345) {
    this.def = def;
    this.clockConfig = { ...DEFAULT_CLOCK, ...(def.clock ?? {}) };
    this.ticksPerSecond = def.ticksPerSecond ?? 10;
    this.rng = createRng(seed);
    this.clockState = createClock(this.clockConfig);
    this.state = def.createState(this.rng);
  }

  get clock(): ClockInfo {
    return clockInfo(this.clockConfig, this.clockState);
  }

  private makeCtx(): Ctx<S> {
    return {
      state: this.state,
      rng: this.rng,
      clock: this.clock,
      tick: this.tick,
      emit: (type, data) => this.emit(type, data),
      endDay: () => this.endDay(),
    };
  }

  emit(type: string, data: Record<string, unknown> = {}) {
    const e: GameEvent = { ...data, type, tick: this.tick };
    this.events.push(e);
    if (this.events.length > 500) this.events.shift();
    for (const l of this.listeners) l(e);
  }

  /** Subscribe to events as they happen. Returns an unsubscribe function. */
  on(fn: (e: GameEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  /** Take and clear the pending events. */
  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private runHook(hook: 'onTick' | 'onDayStart' | 'onDayEnd' | 'onHour') {
    for (const sys of this.def.systems) {
      const fn = sys[hook];
      if (fn) fn.call(sys, this.makeCtx());
    }
  }

  /** End the current day now and start the next one. */
  endDay() {
    this.runHook('onDayEnd');
    this.emit('dayEnd', { day: this.clockState.day });
    this.clockState.day += 1;
    this.clockState.minute = this.clockConfig.startHour * 60;
    this.emit('dayStart', { day: this.clockState.day });
    this.runHook('onDayStart');
  }

  /** Advance the sim by one fixed step. */
  step1() {
    this.tick += 1;
    const prevHour = Math.floor(this.clockState.minute / 60);
    this.clockState.minute += this.clockConfig.minutesPerTick;
    if (this.clockState.minute >= this.clockConfig.endHour * 60) {
      this.endDay();
    } else if (Math.floor(this.clockState.minute / 60) !== prevHour) {
      this.runHook('onHour');
    }
    this.runHook('onTick');
  }

  /** Advance n ticks. */
  step(n = 1) {
    for (let i = 0; i < n; i++) this.step1();
  }

  /** Run until the given day number starts. */
  runUntilDay(day: number, maxTicks = 10_000_000) {
    let guard = 0;
    while (this.clockState.day < day && guard++ < maxTicks) this.step1();
  }

  /** Apply a player command. Unknown commands and refusals return ok:false. */
  send(cmd: Command): CommandResult {
    const handler = this.def.commands[cmd.type];
    if (!handler) return { ok: false, error: `unknown command "${cmd.type}"` };
    const err = handler(this.makeCtx(), cmd);
    if (typeof err === 'string') {
      this.emit('commandRefused', { command: cmd.type, error: err });
      return { ok: false, error: err };
    }
    this.emit('command', { command: cmd.type });
    return { ok: true };
  }

  checkInvariants(): string[] {
    const broken: string[] = [];
    for (const inv of this.def.invariants ?? []) {
      if (!inv.check(this.state, this.clock)) broken.push(inv.name);
    }
    return broken;
  }

  serialize(): SaveData<S> {
    return {
      version: 1,
      game: this.def.name,
      state: structuredClone(this.state),
      clock: { ...this.clockState },
      tick: this.tick,
      rng: this.rng.getState(),
    };
  }

  load(data: SaveData<S>) {
    if (data.game !== this.def.name) throw new Error(`save is for "${data.game}", not "${this.def.name}"`);
    this.state = structuredClone(data.state);
    this.clockState = { ...data.clock };
    this.tick = data.tick;
    this.rng.setState(data.rng);
  }
}

/** Helper so game files get full type checking without writing generics. */
export function defineGame<S>(def: GameDefinition<S>): GameDefinition<S> {
  return def;
}
