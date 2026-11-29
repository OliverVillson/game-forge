/**
 * Game clock: minutes, hours, days, seasons. Advances a fixed number of game
 * minutes per sim tick. A "day" runs from startHour to endHour (endHour may be
 * past 24, e.g. 26 = 2 AM); reaching endHour jumps to the next day's start.
 */
export interface ClockConfig {
  /** Game minutes that pass per sim tick. */
  minutesPerTick: number;
  /** Hour the day starts (e.g. 6). */
  startHour: number;
  /** Hour the day ends; can exceed 24 (e.g. 26 = 2 AM next morning). */
  endHour: number;
  /** Days per season. 0 disables seasons. */
  daysPerSeason: number;
  /** Season names, e.g. ['Spring','Summer','Autumn','Winter']. */
  seasons: string[];
}

export interface ClockState {
  /** Day number, starting at 1. */
  day: number;
  /** Minutes since midnight of the current day (can exceed 1440 when endHour > 24). */
  minute: number;
}

export const DEFAULT_CLOCK: ClockConfig = {
  minutesPerTick: 1,
  startHour: 6,
  endHour: 24,
  daysPerSeason: 28,
  seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
};

export function createClock(cfg: ClockConfig): ClockState {
  return { day: 1, minute: cfg.startHour * 60 };
}

export function clockInfo(cfg: ClockConfig, c: ClockState) {
  const hour = Math.floor(c.minute / 60);
  const minute = c.minute % 60;
  const seasonIndex = cfg.daysPerSeason > 0 && cfg.seasons.length > 0
    ? Math.floor((c.day - 1) / cfg.daysPerSeason) % cfg.seasons.length
    : 0;
  const year = cfg.daysPerSeason > 0 && cfg.seasons.length > 0
    ? Math.floor((c.day - 1) / (cfg.daysPerSeason * cfg.seasons.length)) + 1
    : 1;
  const dayOfSeason = cfg.daysPerSeason > 0 ? ((c.day - 1) % cfg.daysPerSeason) + 1 : c.day;
  /** 0 at day start, 1 at day end. */
  const dayProgress = (c.minute - cfg.startHour * 60) / ((cfg.endHour - cfg.startHour) * 60);
  return {
    day: c.day,
    hour,
    minute,
    hour24: hour % 24,
    season: cfg.seasons[seasonIndex] ?? '',
    seasonIndex,
    dayOfSeason,
    year,
    dayProgress: Math.max(0, Math.min(1, dayProgress)),
    /** "06:30" style label. */
    label: `${String(hour % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}
export type ClockInfo = ReturnType<typeof clockInfo>;
