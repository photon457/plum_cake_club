// Stand-ins used until the backend (Transcribe + Bedrock) is connected, and if it fails.
import type { ExcuseResponse, GameEndRequest, GameEndResponse } from '../../../shared/protocol';
import { type LineKey, pickLine } from '../audio/voices';

const GOOD: [RegExp, LineKey][] = [
  [/water|thirsty|vellam/i, 'ammachi-water'],
  [/bathroom|toilet|susu|loo/i, 'ammachi-bathroom'],
  [/star|santa|carol|church|pray|crib/i, 'ammachi-star'],
  [/mosquito|dream|scared|noise|sleep ?walk/i, 'ammachi-dream'],
];

/** A final answer from Ammachi in one of her recorded lines. */
export function verdict(believed: boolean, key: LineKey): ExcuseResponse {
  const { text, url } = pickLine(key);
  return { done: true, believed, reply: text, audioUrl: url };
}

export function judgeExcuse(text: string, holdingCake: boolean): ExcuseResponse {
  if (!text.trim()) return verdict(false, 'ammachi-silent');
  if (holdingCake) return verdict(false, 'ammachi-holding');
  if (/cake/i.test(text)) return verdict(false, 'ammachi-cake');
  const match = GOOD.find(([pattern]) => pattern.test(text));
  return match ? verdict(true, match[1]) : verdict(false, 'ammachi-liar');
}

export function writeDiary({ names, result, events }: GameEndRequest): GameEndResponse {
  const who = names.join(' and ') || 'Some child';
  const moments = events.filter((e) => /CLANG|chairs|BOW WOW|AMMACHI|moved the cake|cake is gone|scraper|chappals|(appachan|ammachi|uncle|aunty) found|breathing/i.test(e)).slice(-3);
  const story = moments.length ? `What a racket! ${moments.join(' ')}` : 'The house was so quiet I could hear my own snoring.';
  const ending = result === 'win'
    ? `By morning my plum cake was gone. ${who} had crumbs on their face. I am proud, but I will not say it.`
    : `${who} got nothing. My cake is safe, and tomorrow I will eat it in front of everyone.`;
  return { diary: `Dear diary, Christmas Eve. ${who} thought I was fast asleep. ${story} ${ending} — Appachan` };
}
