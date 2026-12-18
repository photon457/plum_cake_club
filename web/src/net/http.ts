// Calls to the backend's HTTP API. Set VITE_API_URL in web/.env.local to turn them on.
// Without it, or when a call fails or is slow, the game uses its own stand-ins.
import type { ExcuseRequest, ExcuseResponse, GameEndRequest, GameEndResponse } from '../../../shared/protocol';
import { judgeExcuse, writeDiary } from '../sim/excuse';

const API = import.meta.env.VITE_API_URL as string | undefined;
export const hasBackend = Boolean(API);

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}

const audio = (url: unknown) =>
  (typeof url === 'string' && /^(https:\/\/|data:audio\/mpeg;base64,)/.test(url) ? url : undefined);

/** One turn of the talk. A typed line is used instead of the recording. The stand-in always decides at once. */
export async function askAmmachi(request: ExcuseRequest, typed: string): Promise<ExcuseResponse> {
  if (API && (request.audioBase64 || typed.trim())) {
    try {
      const data = await post('/excuse', { ...request, text: typed.trim() });
      if (typeof data.done === 'boolean' && typeof data.believed === 'boolean' && typeof data.reply === 'string') {
        return {
          done: data.done, believed: data.believed, reply: data.reply.slice(0, 300),
          heard: typeof data.heard === 'string' ? data.heard.slice(0, 300) : undefined, audioUrl: audio(data.audioUrl),
        };
      }
    } catch (error) {
      console.warn('Excuse service unavailable', error);
    }
  }
  // A spoken excuse the server could not hear must not count as silence.
  if (!typed.trim() && request.audioBase64) {
    return Math.random() < 0.5
      ? { done: true, believed: true, reply: 'Hmm. Go to bed, I did not hear a word.' }
      : { done: true, believed: false, reply: 'Mumbling at this hour? I knew it!' };
  }
  return judgeExcuse(typed, request.holdingCake);
}

export async function fetchDiary(request: GameEndRequest): Promise<GameEndResponse> {
  if (API) {
    try {
      const data = await post('/game-end', request);
      if (typeof data.diary === 'string') return { diary: data.diary.slice(0, 2000), audioUrl: audio(data.audioUrl) };
    } catch (error) {
      console.warn('Diary service unavailable', error);
    }
  }
  return writeDiary(request);
}
