/** Plain grid helpers for the sim (no Phaser). */
export interface Point { x: number; y: number }

/** Grid stored as plain arrays inside state (state must stay JSON-safe for saves). */
export function makeGrid<T>(w: number, h: number, fill: (x: number, y: number) => T): T[][] {
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => fill(x, y)));
}

export function neighbours4(p: Point): Point[] {
  return [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }];
}

export function manhattan(a: Point, b: Point) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

/** Breadth-first path on a grid. Returns steps from start (exclusive) to goal, or null. */
export function findPath(w: number, h: number, start: Point, goal: Point, walkable: (x: number, y: number) => boolean): Point[] | null {
  const key = (p: Point) => p.y * w + p.x;
  const prev = new Map<number, number>();
  const q: Point[] = [start];
  prev.set(key(start), -1);
  while (q.length) {
    const cur = q.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) {
      const path: Point[] = [];
      let k = key(cur);
      while (k !== key(start)) { path.unshift({ x: k % w, y: Math.floor(k / w) }); k = prev.get(k)!; }
      return path;
    }
    for (const n of neighbours4(cur)) {
      if (n.x < 0 || n.y < 0 || n.x >= w || n.y >= h) continue;
      if (prev.has(key(n))) continue;
      if (!walkable(n.x, n.y) && !(n.x === goal.x && n.y === goal.y)) continue;
      prev.set(key(n), key(cur));
      q.push(n);
    }
  }
  return null;
}
