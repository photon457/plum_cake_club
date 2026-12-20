// Christmas Friend: what the page and the server say to each other. One question, one answer, over HTTP.
export const MIN_PEOPLE = 3;
export const MAX_PEOPLE = 24;
export const MAX_NAME = 14;
export const MAX_TITLE = 40;
export const MAX_WISH = 600;
export const MAX_ADDRESS = 300;
export const MAX_AMOUNT = 1_000_000;
export const CURRENCIES = ['INR', 'AED', 'AUD', 'CAD', 'EUR', 'GBP', 'QAR', 'SAR', 'SGD', 'USD'] as const;
/** Everything about a group is deleted this long after its gift day. */
export const KEEP_DAYS = 30;

/** How far a giver has got. */
export type Progress = 'none' | 'bought' | 'posted';

export interface Plan { title: string; amount: number; currency: string; /** YYYY-MM-DD, in India */ day: string }

/** With `room` and `token`, except for the first three. */
export type Ask =
  | { do: 'peek'; room: string }
  | ({ do: 'start'; name: string } & Plan)
  | { do: 'join'; room: string; name: string }
  | { do: 'look' }
  | { do: 'wish'; wish: string; address: string }
  | ({ do: 'plan' } & Plan)
  | { do: 'apart'; a: string; b: string; on: boolean }
  | { do: 'draw' }
  | { do: 'progress'; progress: Progress }
  | { do: 'arrived'; on: boolean }
  | { do: 'leave' }
  | { do: 'remove'; id: string }
  | { do: 'admit'; id: string };

export interface View extends Plan {
  room: string;
  you: string;
  organiser: string;
  stage: 'gather' | 'drawn' | 'open';
  /** `hasWish`: they have written a wishlist. Not what is in it. */
  people: { id: string; name: string; hasWish: boolean }[];
  /** Came after the draw. The organiser lets them in. */
  waiting: { id: string; name: string }[];
  wish: string;
  address: string;
  /** The last person to drop out after a draw. Everyone is told the same, whether or not it changed anything for them. */
  lately: { name: string; at: number; redraw: boolean } | null;
  /** Only for the organiser. */
  apart?: [string, string][];
  /** Who you give to. */
  friend?: { name: string; wish: string; address: string; arrived: boolean; isNew: boolean };
  progress?: Progress;
  /** Your own present. It says nothing about who sends it. */
  parcel?: { posted: boolean; arrived: boolean };
  /** How many presents are bought or posted, and posted. */
  tally?: { bought: number; posted: number };
  /** On the gift day: who gave to whom. */
  list?: { from: string; to: string }[];
}

export type Answer =
  | { ok: true; view?: View; token?: string; peek?: { title: string; people: number; drawn: boolean } }
  /** `gone`: the page should forget this group. */
  | { ok: false; reason: string; gone?: boolean };
