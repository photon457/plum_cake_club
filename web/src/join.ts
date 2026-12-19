// Sends a player from one page straight into a room on another. The name travels in sessionStorage, never in the address.
import { GAMES, codeFor, readCode, type GameId } from '../../shared/codes';

const KEY = 'join';

export function goToRoom(game: GameId, code: string, name: string) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ code, name })); } catch { /* private window: the game asks for the name */ }
  location.assign(`${GAMES[game].path}?join=${code}`);
}

/** The room and name this page was just sent, once. */
export function sentHere(game: GameId): { code: string; name: string } | null {
  try {
    const sent = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    sessionStorage.removeItem(KEY);
    const code = codeFor(game, String(sent?.code ?? ''));
    return code && typeof sent.name === 'string' && sent.name ? { code, name: sent.name } : null;
  } catch { return null; }
}

/** A code typed into the wrong game still takes you to the right one. */
export function isElsewhere(game: GameId, typed: string, name: string): boolean {
  const found = readCode(typed);
  if (!found || found.game === game) return false;
  goToRoom(found.game, found.code, name);
  return true;
}
