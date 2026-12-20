// Room codes, the same for every game: two letters that say which game, then the room's own four.
// The servers only know the last part. The site adds the first two when it shows a code and drops them when it joins.

export const GAMES = {
  appachan: { prefix: 'AP', name: 'Don’t Wake Appachan', path: '/appachan/' },
  roulette: { prefix: 'RR', name: 'Resolution Roulette', path: '/roulette/' },
  chrillion: { prefix: 'CH', name: 'Chrillion', path: '/chrillion/' },
  grinch: { prefix: 'FG', name: 'Find the Grinch', path: '/grinch/' },
  friend: { prefix: 'CF', name: 'Christmas Friend', path: '/friend/' },
} as const;
export type GameId = keyof typeof GAMES;

const ROOM = /^[A-HJ-NP-Z]{4}$/; // no I or O, which look like 1 and 0
const OLD_ROULETTE = /^[A-HJ-NP-Z]{5}$/; // rooms from a Roulette server that has not been updated

const tidy = (typed: string) => typed.toUpperCase().replace(/[\s-]/g, '');
const isRoom = (game: GameId, room: string) => ROOM.test(room) || (game === 'roulette' && OLD_ROULETTE.test(room));

/** Which game the first two letters belong to. Works while the code is still being typed. */
export function gameOf(typed: string): GameId | null {
  const start = tidy(typed).slice(0, 2);
  return (Object.keys(GAMES) as GameId[]).find((id) => GAMES[id].prefix === start) ?? null;
}

/** A whole code, for whichever game it opens. */
export function readCode(typed: string): { game: GameId; code: string } | null {
  const code = tidy(typed), game = gameOf(code);
  return game && isRoom(game, code.slice(2)) ? { game, code } : null;
}

/** On a game's own page the two letters may be left out, as in links sent before they existed. */
export function codeFor(game: GameId, typed: string): string | null {
  const whole = readCode(typed);
  if (whole) return whole.game === game ? whole.code : null;
  const room = tidy(typed);
  return isRoom(game, room) ? GAMES[game].prefix + room : null;
}

export const withGame = (game: GameId, room: string) => GAMES[game].prefix + room;
export const roomPart = (code: string) => code.slice(2);
