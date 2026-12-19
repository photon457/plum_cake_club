// What a player looks like. Plain data, so the multiplayer server can store it and send it to the other players.
export type HairStyle = 'none' | 'short' | 'side' | 'long' | 'bun' | 'curly';
export type Outfit = 'pants' | 'mundu' | 'lungi' | 'skirt' | 'saree';
export type Extra = 'santa' | 'glasses' | 'moustache' | 'beard' | 'bindi' | 'flowers' | 'headband' | 'shawl' | 'chain';

export interface Appearance {
  skin: string;      // #rrggbb
  top: string;       // shirt or blouse
  bottom: string;    // trousers, mundu, lungi, skirt or saree
  hair: string;
  accent: string;    // shawl, saree pallu, lungi checks, headband
  hairStyle: HairStyle;
  outfit: Outfit;
  extras: Extra[];
  height: number;    // metres
  girth: number;     // 1 is average; wider or slimmer
}

export const SKIN_TONES = ['#f1c9a5', '#d9a47a', '#c68a62', '#a9714c', '#8a5a3c', '#6a4430'];
export const HAIR_COLORS = ['#120d0b', '#3a2416', '#6a4a2a', '#c9c9cf', '#e8e8e8', '#8a2a1a'];
export const CLOTH_COLORS = ['#2fa89a', '#2a5aa8', '#c9303a', '#e8b04b', '#2a8a4a', '#a8467a', '#f4f1e8', '#6a4a8a', '#e8742a'];
export const HAIR_STYLES: HairStyle[] = ['short', 'side', 'long', 'bun', 'curly', 'none'];
export const OUTFITS: Outfit[] = ['pants', 'mundu', 'lungi', 'skirt', 'saree'];
export const EXTRAS: Extra[] = ['santa', 'glasses', 'moustache', 'beard', 'bindi', 'flowers', 'headband', 'shawl', 'chain'];

export type PresetId = 'cousin' | 'appachan' | 'ammachi' | 'uncle' | 'aunty' | 'kunjumon';

export const PRESETS: Record<PresetId, Appearance> = {
  cousin: { skin: '#c68a62', top: '#2fa89a', bottom: '#2b4a78', hair: '#17100c', accent: '#c9303a', hairStyle: 'short', outfit: 'pants', extras: ['santa'], height: 1.3, girth: 1 },
  appachan: { skin: '#b9805a', top: '#f4f1e8', bottom: '#f2eee2', hair: '#e8e8e8', accent: '#e9e2cc', hairStyle: 'none', outfit: 'mundu', extras: ['glasses', 'moustache', 'shawl'], height: 1.72, girth: 1 },
  ammachi: { skin: '#c99069', top: '#f6f3ec', bottom: '#f2eee2', hair: '#c9c9cf', accent: '#ecdca8', hairStyle: 'bun', outfit: 'saree', extras: ['glasses', 'chain'], height: 1.55, girth: 1 },
  uncle: { skin: '#a9714c', top: '#d9a441', bottom: '#2f5d8a', hair: '#15100d', accent: '#c7d9ea', hairStyle: 'side', outfit: 'lungi', extras: ['moustache', 'chain'], height: 1.8, girth: 1.18 },
  aunty: { skin: '#c28a66', top: '#a8467a', bottom: '#8d3765', hair: '#120d0b', accent: '#d8a0c0', hairStyle: 'bun', outfit: 'saree', extras: ['bindi', 'flowers', 'chain'], height: 1.62, girth: 1 },
  kunjumon: { skin: '#cb946c', top: '#f0c02c', bottom: '#3f8a4a', hair: '#1a120d', accent: '#c9303a', hairStyle: 'curly', outfit: 'pants', extras: [], height: 1.0, girth: 1 },
};

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);

/** A look from the network or from storage, made safe: unknown values fall back to the default cousin. */
export function cleanLook(value: unknown): Appearance {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const base = PRESETS.cousin;
  const colour = (x: unknown, fallback: string) => (typeof x === 'string' && HEX.test(x) ? x.toLowerCase() : fallback);
  return {
    skin: colour(v.skin, base.skin), top: colour(v.top, base.top), bottom: colour(v.bottom, base.bottom),
    hair: colour(v.hair, base.hair), accent: colour(v.accent, base.accent),
    hairStyle: HAIR_STYLES.includes(v.hairStyle as HairStyle) ? (v.hairStyle as HairStyle) : base.hairStyle,
    outfit: OUTFITS.includes(v.outfit as Outfit) ? (v.outfit as Outfit) : base.outfit,
    extras: Array.isArray(v.extras) ? EXTRAS.filter((e) => (v.extras as unknown[]).includes(e)) : [...base.extras],
    height: clamp(v.height, 1.05, 1.6, base.height),
    girth: clamp(v.girth, 0.85, 1.25, base.girth),
  };
}
