// What an answer is worth: its points, its rank, and what friends and the lantern do to it.

/** [share of people who would say it, points]. In between, points follow a smooth curve. */
const CURVE: [number, number][] = [[0.3, 10], [0.13, 25], [0.06, 45], [0.025, 70], [0.004, 100]];
const between = (x: number, x0: number, x1: number, y0: number, y1: number) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);

/** 10 to 100, in fives: the fewer who say it, the more it is worth. */
export function pointsForShare(share: number): number {
  const i = CURVE.findIndex(([s]) => share >= s);
  if (i === 0) return 10;
  if (i < 0) return 100;
  const [[s0, p0], [s1, p1]] = [CURVE[i - 1], CURVE[i]];
  return 5 * Math.round(between(Math.log(share), Math.log(s0), Math.log(s1), p0, p1) / 5);
}
/** The other way round: about how many people our guess of the points stands for. */
export function shareForPoints(points: number): number {
  const i = CURVE.findIndex(([, p]) => points <= p);
  if (i === 0) return CURVE[0][0];
  if (i < 0) return CURVE.at(-1)![0];
  const [[s0, p0], [s1, p1]] = [CURVE[i - 1], CURVE[i]];
  return Math.exp(between(points, p0, p1, Math.log(s0), Math.log(s1)));
}

export interface Rank { id: 'coal' | 'tinsel' | 'cane' | 'bell' | 'sleigh' | 'chrillion'; name: string; from: number; line: string; emoji: string }
export const RANKS: Rank[] = [
  { id: 'coal', name: 'Lump of coal', from: 0, line: 'Nothing to lift you this time.', emoji: '⚫' },
  { id: 'tinsel', name: 'Tinsel', from: 10, line: 'It’s on every tree.', emoji: '🎀' },
  { id: 'cane', name: 'Candy cane', from: 25, line: 'Sweet, but plenty of people had it.', emoji: '🍬' },
  { id: 'bell', name: 'Silver bell', from: 45, line: 'Now that rings. Not many say it.', emoji: '🔔' },
  { id: 'sleigh', name: 'Santa’s sleigh', from: 70, line: 'Rare. Few people get up here.', emoji: '🛷' },
  { id: 'chrillion', name: 'Chrillion', from: 90, line: 'Hardly anyone alive would say that.', emoji: '🌟' },
];
export const rankOf = (points: number): Rank => RANKS.findLast((r) => points >= r.from) ?? RANKS[0];

/** Friends who give the same answer share its points. The lantern, lit once a climb, doubles what is left. */
export const gain = (points: number, same = 1, lantern = false) => 5 * Math.ceil(points / Math.max(1, same) / 5) * (lantern ? 2 : 1);
