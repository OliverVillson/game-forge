/** Save and load to browser storage (localStorage). One slot per game name. */
import type { SaveData, Simulation } from '../sim/engine';

const key = (game: string) => `forge-save:${game}`;

export function saveGame<S>(sim: Simulation<S>): boolean {
  try {
    localStorage.setItem(key(sim.def.name), JSON.stringify(sim.serialize()));
    return true;
  } catch {
    return false;
  }
}

export function hasSave(game: string): boolean {
  try {
    return localStorage.getItem(key(game)) !== null;
  } catch {
    return false;
  }
}

export function loadGame<S>(sim: Simulation<S>): boolean {
  try {
    const raw = localStorage.getItem(key(sim.def.name));
    if (!raw) return false;
    sim.load(JSON.parse(raw) as SaveData<S>);
    return true;
  } catch (e) {
    console.warn('[save] could not load save', e);
    return false;
  }
}

export function deleteSave(game: string) {
  try { localStorage.removeItem(key(game)); } catch { /* ignore */ }
}

/** Called by SimScene at every new day. Disabled in test mode so tests start clean. */
export function autosave<S>(sim: Simulation<S>) {
  if (new URLSearchParams(location.search).has('test')) return;
  saveGame(sim);
}
