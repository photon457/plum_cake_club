import { SITE } from './site';

export type GameTheme = 'christmas' | 'newyear';
export type PresentColor = 'red' | 'green' | 'gold' | 'blue';

export interface GameInfo {
  id: string;
  title: string;
  blurb: string;
  theme: GameTheme;
  status: 'live' | 'soon';
  players: string;
  /** Where "Play now" goes. Only live games have one. */
  url?: string;
  /** Box colour on the shelf; also picks the closed sprite. */
  accent: PresentColor;
  spriteClosed: string;
  spriteOpen?: string;
  /** Small chips on a live card. */
  chips?: string[];
}

const sprite = (name: string) => `/assets/landing/${name}.webp`;

/** Every game on the shelf. Add a new one here and it appears, in this order. */
export const GAMES: GameInfo[] = [
  {
    id: 'appachan',
    title: "Don't Wake Appachan",
    blurb: "Sneak through a sleeping Kerala house at midnight and steal Appachan's plum cake. Your microphone is the noise meter: laugh and he wakes up.",
    theme: 'christmas',
    status: 'live',
    players: '2-4 players',
    url: SITE.appachanUrl,
    accent: 'red',
    spriteClosed: sprite('present-closed-red'),
    spriteOpen: sprite('present-open'),
    chips: ['2-4 players', 'Needs a mic', 'Plays in your browser'],
  },
  {
    id: 'chimney',
    title: 'Down the Chimney',
    blurb: 'Rare answers score more, and each point drops you further down a chimney.',
    theme: 'christmas',
    status: 'soon',
    players: 'Whole family',
    accent: 'green',
    spriteClosed: sprite('present-closed-green'),
  },
  {
    id: 'grinch',
    title: 'Find the Grinch',
    blurb: 'Everyone gets the same secret Christmas word except one player. Give one-word clues and vote out the bluffer.',
    theme: 'christmas',
    status: 'soon',
    players: '3 or more',
    accent: 'gold',
    spriteClosed: sprite('present-closed-gold'),
  },
  {
    id: 'roulette',
    title: 'Resolution Roulette',
    blurb: 'Write secret resolutions for each other, guess who wrote what, and seal them in a midnight time capsule.',
    theme: 'newyear',
    status: 'soon',
    players: 'Whole family',
    accent: 'blue',
    spriteClosed: sprite('present-closed-blue'),
  },
  {
    id: 'countdown',
    title: 'Blind Countdown',
    blurb: 'The clock vanishes. Tap exactly at zero while the AI host throws fake countdowns at you.',
    theme: 'newyear',
    status: 'soon',
    players: 'Whole family',
    accent: 'red',
    spriteClosed: sprite('present-closed-red'),
  },
  {
    id: 'heist',
    title: 'Midnight Heist',
    blurb: 'Shh. A second night, a bigger house.',
    theme: 'christmas',
    status: 'soon',
    players: 'Whole family',
    accent: 'gold',
    spriteClosed: sprite('present-closed-gold'),
  },
];
