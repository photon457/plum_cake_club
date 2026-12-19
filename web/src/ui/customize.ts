// The "your character" screen: five choices, each shown live on the cousin beside it. Saved in this browser.
import { type Appearance, type Extra, type HairStyle, type Outfit, PRESETS, SKIN_TONES, cleanLook } from '../../../shared/appearance';

const KEY = 'appachan.look';

export function loadLook(): Appearance {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return cleanLook(JSON.parse(saved));
  } catch {
    // A broken save just means the default look.
  }
  return cleanLook(PRESETS.cousin);
}

const HAIR: [HairStyle, string][] = [['short', 'Short'], ['side', 'Side parting'], ['curly', 'Curly'], ['long', 'Long'], ['bun', 'Bun']];
const CLOTHES: [Outfit, string][] = [['pants', 'Shirt and trousers'], ['mundu', 'Mundu'], ['lungi', 'Lungi'], ['skirt', 'Skirt'], ['saree', 'Saree']];
const WEARING: [Extra | 'none', string][] = [
  ['santa', 'Santa hat'], ['glasses', 'Glasses'], ['flowers', 'Flowers'], ['headband', 'Headband'], ['moustache', 'Moustache'], ['beard', 'Beard'], ['none', 'Nothing extra'],
];
/** Colours chosen to go together, so one tap dresses the whole cousin. */
const SETS = [
  { name: 'Teal and navy', top: '#2fa89a', bottom: '#2b4a78', accent: '#c9303a' },
  { name: 'Red and cream', top: '#c9303a', bottom: '#f4f1e8', accent: '#e8b04b' },
  { name: 'Gold and green', top: '#e8b04b', bottom: '#2a8a4a', accent: '#c9303a' },
  { name: 'Blue and cream', top: '#2a5aa8', bottom: '#f4f1e8', accent: '#e8b04b' },
  { name: 'Pink and purple', top: '#a8467a', bottom: '#6a4a8a', accent: '#e8b04b' },
  { name: 'Cream and orange', top: '#f4f1e8', bottom: '#e8742a', accent: '#c9303a' },
];

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function createCustomizer(host: HTMLElement, onChange: (look: Appearance) => void) {
  let look = loadLook();
  const updates: (() => void)[] = []; // each control shows the current look again after a change
  const change = (patch: Partial<Appearance>) => {
    look = cleanLook({ ...look, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* private mode: fine */ }
    updates.forEach((update) => update());
    onChange(look);
  };

  const row = (label: string, ...content: HTMLElement[]) => {
    const r = document.createElement('div');
    r.className = 'row';
    r.setAttribute('role', 'group');
    r.setAttribute('aria-label', label);
    r.append(Object.assign(document.createElement('span'), { textContent: label }), ...content);
    host.append(r);
  };

  /** One thing at a time, with a button either side to step through the list. */
  const stepper = <T>(label: string, options: [T, string][], current: () => T, set: (value: T) => void) => {
    const value = document.createElement('output');
    const index = () => Math.max(0, options.findIndex(([o]) => o === current()));
    const button = (by: number, name: string) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: `step ${by < 0 ? 'back' : 'next'}` });
      b.setAttribute('aria-label', `${name} ${label.toLowerCase()}`);
      b.onclick = () => set(options[(index() + by + options.length) % options.length][0]);
      return b;
    };
    updates.push(() => { value.textContent = options[index()][1]; });
    row(label, button(-1, 'Previous'), value, button(1, 'Next'));
  };

  const swatches = (label: string, options: { name: string; paint: string; on: () => boolean; set: () => void }[]) =>
    row(label, ...options.map(({ name, paint, on, set }) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'swatch', onclick: set });
      b.style.background = paint;
      b.setAttribute('aria-label', name);
      updates.push(() => { b.classList.toggle('on', on()); b.setAttribute('aria-pressed', String(on())); });
      return b;
    }));

  swatches('Skin', SKIN_TONES.map((skin, i) => ({ name: `Skin tone ${i + 1}`, paint: skin, on: () => look.skin === skin, set: () => change({ skin }) })));
  stepper('Hair', HAIR, () => look.hairStyle, (hairStyle) => change({ hairStyle }));
  stepper('Clothes', CLOTHES, () => look.outfit, (outfit) => change({ outfit }));
  swatches('Colours', SETS.map(({ name, ...set }) => ({
    name,
    paint: `linear-gradient(135deg, ${set.top} 50%, ${set.bottom} 50%)`,
    on: () => look.top === set.top && look.bottom === set.bottom,
    set: () => change(set),
  })));
  stepper('Extra', WEARING, () => look.extras[0] ?? 'none', (extra) => change({ extras: extra === 'none' ? [] : [extra] }));

  const random = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Surprise me', className: 'quiet' });
  random.onclick = () => {
    const { name: _, ...set } = pick(SETS);
    const extra = pick(WEARING)[0];
    change({ ...PRESETS.cousin, ...set, skin: pick(SKIN_TONES), hairStyle: pick(HAIR)[0], outfit: pick(CLOTHES)[0], extras: extra === 'none' ? [] : [extra] });
  };
  host.append(random);
  updates.forEach((update) => update());
}
