// The "who are you" screen: pick a look from the shared palettes. Saved in this browser and shown live on the title screen.
import { type Appearance, CLOTH_COLORS, EXTRAS, HAIR_COLORS, HAIR_STYLES, OUTFITS, PRESETS, SKIN_TONES, cleanLook } from '../../../shared/appearance';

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

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function createCustomizer(host: HTMLElement, onChange: (look: Appearance) => void) {
  let look = loadLook();
  const change = (patch: Partial<Appearance>) => {
    look = cleanLook({ ...look, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* private mode: fine */ }
    draw();
    onChange(look);
  };

  const row = (label: string, ...content: HTMLElement[]) => {
    const r = document.createElement('div');
    r.className = 'row';
    const name = document.createElement('span');
    name.textContent = label;
    r.append(name, ...content);
    return r;
  };

  const swatches = (label: string, colors: string[], current: string, set: (c: string) => void) =>
    row(label, ...colors.map((color) => {
      const b = document.createElement('button');
      b.className = `swatch${color === current ? ' on' : ''}`;
      b.style.background = color;
      b.setAttribute('aria-label', `${label} ${color}`);
      b.onclick = () => set(color);
      return b;
    }));

  const chips = <T extends string>(label: string, options: readonly T[], isOn: (o: T) => boolean, set: (o: T) => void) =>
    row(label, ...options.map((option) => {
      const b = document.createElement('button');
      b.className = `chip${isOn(option) ? ' on' : ''}`;
      b.textContent = option;
      b.onclick = () => set(option);
      return b;
    }));

  const slider = (label: string, min: number, max: number, step: number, value: number, set: (v: number) => void) => {
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.setAttribute('aria-label', label);
    input.oninput = () => set(Number(input.value));
    return row(label, input);
  };

  function draw() {
    const buttons = document.createElement('div');
    buttons.className = 'row actions';
    const random = Object.assign(document.createElement('button'), { textContent: '🎲 Surprise me', className: 'chip' });
    random.onclick = () => change({
      skin: pick(SKIN_TONES), top: pick(CLOTH_COLORS), bottom: pick(CLOTH_COLORS), hair: pick(HAIR_COLORS), accent: pick(CLOTH_COLORS),
      hairStyle: pick(HAIR_STYLES), outfit: pick(OUTFITS), extras: EXTRAS.filter(() => Math.random() < 0.25),
      height: 1.15 + Math.random() * 0.3, girth: 0.92 + Math.random() * 0.25,
    });
    const reset = Object.assign(document.createElement('button'), { textContent: 'Reset', className: 'chip' });
    reset.onclick = () => change(PRESETS.cousin);
    buttons.append(random, reset);
    host.replaceChildren(
      chips('Hair', HAIR_STYLES, (o) => look.hairStyle === o, (hairStyle) => change({ hairStyle })),
      swatches('Hair colour', HAIR_COLORS, look.hair, (hair) => change({ hair })),
      swatches('Skin', SKIN_TONES, look.skin, (skin) => change({ skin })),
      chips('Outfit', OUTFITS, (o) => look.outfit === o, (outfit) => change({ outfit })),
      swatches('Shirt', CLOTH_COLORS, look.top, (top) => change({ top })),
      swatches('Bottom', CLOTH_COLORS, look.bottom, (bottom) => change({ bottom })),
      swatches('Accent', CLOTH_COLORS, look.accent, (accent) => change({ accent })),
      chips('Extras', EXTRAS, (o) => look.extras.includes(o), (extra) => change({ extras: look.extras.includes(extra) ? look.extras.filter((e) => e !== extra) : [...look.extras, extra] })),
      slider('Height', 1.05, 1.6, 0.01, look.height, (height) => { look = cleanLook({ ...look, height }); onChange(look); try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* fine */ } }),
      slider('Build', 0.85, 1.25, 0.01, look.girth, (girth) => { look = cleanLook({ ...look, girth }); onChange(look); try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* fine */ } }),
      buttons,
    );
  }

  draw();
  return { look: () => look };
}
