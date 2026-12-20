// Christmas Friend: who gives to whom. Nobody gives to themselves, and pairs kept apart never give to each other.
import type { Random } from '../roulette/game';

/** Giver id to receiver id. */
export type Draw = Record<string, string>;
/** Two people who must not draw each other. */
export type Pair = [string, string];

const isApart = (apart: readonly Pair[], a: string, b: string) => apart.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
export const may = (apart: readonly Pair[], giver: string, receiver: string) => giver !== receiver && !isApart(apart, giver, receiver);

export function isValid(draw: Draw, ids: readonly string[], apart: readonly Pair[]) {
  return Object.keys(draw).length === ids.length && new Set(Object.values(draw)).size === ids.length
    && ids.every((id) => ids.includes(draw[id]) && may(apart, id, draw[id]));
}

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = random(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * The cheapest way to give everyone one receiver (the Hungarian method), or null if there is none.
 * `cost[g][r]` is Infinity where g may not give to r.
 */
function cheapest(cost: number[][]): number[] | null {
  const n = cost.length, u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), giverOf = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
  for (let g = 1; g <= n; g++) {
    giverOf[0] = g;
    let at = 0;
    const least = Array(n + 1).fill(Infinity), used = Array(n + 1).fill(false);
    do {
      used[at] = true;
      const i = giverOf[at];
      let step = Infinity, next = -1;
      for (let r = 1; r <= n; r++) {
        if (used[r]) continue;
        const now = cost[i - 1][r - 1] - u[i] - v[r];
        if (now < least[r]) { least[r] = now; way[r] = at; }
        if (least[r] < step) { step = least[r]; next = r; }
      }
      if (next < 0) return null; // nobody left whom this person, or anyone they could swap with, may give to
      for (let r = 0; r <= n; r++) if (used[r]) { u[giverOf[r]] += step; v[r] -= step; } else least[r] -= step;
      at = next;
    } while (giverOf[at] !== 0);
    do { const before = way[at]; giverOf[at] = giverOf[before]; at = before; } while (at);
  }
  const out = Array(n).fill(0);
  for (let r = 1; r <= n; r++) out[giverOf[r] - 1] = r - 1;
  return out;
}

function solve(ids: readonly string[], cost: (giver: string, receiver: string) => number): Draw | null {
  const found = cheapest(ids.map((g) => ids.map((r) => cost(g, r))));
  return found && Object.fromEntries(ids.map((id, i) => [id, ids[found[i]]]));
}

/** A fresh draw, or null if the pairs kept apart make one impossible. */
export function freshDraw(ids: readonly string[], apart: readonly Pair[], random: Random): Draw | null {
  // Shuffling until it fits makes every valid draw equally likely, so nobody can work out the odds.
  for (let tries = 0; tries < 3000; tries++) {
    const receivers = shuffled(ids, random);
    if (ids.every((id, i) => may(apart, id, receivers[i]))) return Object.fromEntries(ids.map((id, i) => [id, receivers[i]]));
  }
  // So many pairs that luck will not do it: look for one properly.
  return solve(ids, (g, r) => (may(apart, g, r) ? random(1_000_000) : Infinity));
}

/**
 * Repairs a draw after people left or arrived. As few givers as possible get someone new, and those who have already
 * bought something only if there is no other way. Null if the pairs kept apart make it impossible.
 */
export function mend(old: Draw, ids: readonly string[], apart: readonly Pair[], spent: (giver: string) => number, random: Random): Draw | null {
  const CHANGE = 1_000_000; // far more than all the random parts together, which only choose between equal repairs
  return solve(ids, (g, r) => (!may(apart, g, r) ? Infinity : old[g] === r ? 0 : CHANGE * (1 + spent(g) * 100) + random(10_000)));
}

/** People who, between them, have too few others left to give to. Null if a draw is possible. */
export function blocked(ids: readonly string[], apart: readonly Pair[]): { givers: string[]; receivers: string[] } | null {
  const giverOf = new Map<string, string>();
  for (const id of ids) {
    const seen = new Set<string>();
    const place = (g: string): boolean => ids.some((r) => {
      if (seen.has(r) || !may(apart, g, r)) return false;
      seen.add(r);
      const there = giverOf.get(r);
      if (there !== undefined && !place(there)) return false;
      giverOf.set(r, g);
      return true;
    });
    if (!place(id)) return { givers: [id, ...[...seen].map((r) => giverOf.get(r)!)], receivers: [...seen] };
  }
  return null;
}

/** People who would get the same person in every possible draw, so that it is no secret. */
export function forced(ids: readonly string[], apart: readonly Pair[]): Pair[] {
  return ids.flatMap((g): Pair[] => {
    const open = ids.filter((r) => may(apart, g, r) && solve(ids, (x, y) => (may(apart, x, y) && (x === g) === (y === r) ? 0 : Infinity)));
    return open.length === 1 ? [[g, open[0]]] : [];
  });
}
