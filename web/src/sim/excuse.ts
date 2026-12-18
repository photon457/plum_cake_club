// Stand-ins used until the backend (Transcribe + Bedrock) is connected, and if it fails.
import type { ExcuseResponse, GameEndRequest, GameEndResponse } from '../../../shared/protocol';

const GOOD: [RegExp, string][] = [
  [/water|thirsty|vellam/i, 'Water? Fine. Drink and go straight to bed.'],
  [/bathroom|toilet|susu|loo/i, 'Go quickly, and do not wake your Appachan.'],
  [/star|santa|carol|church|pray|crib/i, 'Ayyo, such a good child. Now sleep, mone.'],
  [/mosquito|dream|scared|noise|sleep ?walk/i, 'Hmm. Say your prayers and go back to bed.'],
];

export function judgeExcuse(text: string, holdingCake: boolean): ExcuseResponse {
  if (!text.trim()) return { done: true, believed: false, reply: 'Nothing to say? I knew it!' };
  if (holdingCake) return { done: true, believed: false, reply: 'And that cake is walking with you, is it?' };
  if (/cake/i.test(text)) return { done: true, believed: false, reply: 'Cake! At least you are honest. No cake for you.' };
  const match = GOOD.find(([pattern]) => pattern.test(text));
  return match ? { done: true, believed: true, reply: match[1] } : { done: true, believed: false, reply: 'You think your Ammachi was born yesterday?' };
}

export function writeDiary({ names, result, events }: GameEndRequest): GameEndResponse {
  const who = names.join(' and ') || 'Some child';
  const moments = events.filter((e) => /CLANG|chairs|BOW WOW|AMMACHI|moved the cake|cake is gone|scraper|chappals|found you|breathing/i.test(e)).slice(-3);
  const story = moments.length ? `What a racket! ${moments.join(' ')}` : 'The house was so quiet I could hear my own snoring.';
  const ending = result === 'win'
    ? `By morning my plum cake was gone. ${who} had crumbs on their face. I am proud, but I will not say it.`
    : `${who} got nothing. My cake is safe, and tomorrow I will eat it in front of everyone.`;
  return { diary: `Dear diary, Christmas Eve. ${who} thought I was fast asleep. ${story} ${ending} — Appachan` };
}
