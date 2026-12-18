// The "who are you" screen: pick a look from the shared palettes. Saved in this browser, shown live on the title screen.
import { type Appearance, CLOTH_COLORS, EXTRAS, HAIR_COLORS, HAIR_STYLES, OUTFITS, PRESETS, SKIN_TONES } from '../../../shared/appearance';

const KEY = 'appachan.look';

export function loadLook(): Appearance {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Appearance> | null;
    if (saved) return { ...PRESETS.cousin, ...saved, extras: Array.isArray(saved.extras) ? saved.extras : PRESETS.cousin.extras };
  } catch {
    // A broken save just means the default look.
  }
  return { ...PRESETS.cousin, extras: [...PRESETS.cousin.extras] };
}

export function createCustomizer(host: HTMLElement, onChange: (look: Appearance) => void) {
  let look = loadLook();
  const change = (patch: Partial<Appearance>) => {
    look = { ...look, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* private mode: fine */ }
    draw();
    onChange(look);
  };

  const swatches = (label: string, colors: string[], current: string, set: (c: string) => void) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.append(Object.assign(document.createElement('span'), { textContent: label }));
    for (const color of colors) {
      const b = document.createElement('button');
      b.className = `swatch${color === current ? ' on' : ''}`;
      b.style.background = color;
      b.title = color;
      b.setAttribute('aria-label', `${label} ${color}`);
      b.onclick = () => set(color);
      row.append(b);
    }
    return row;
  };

  const choose = <T extends string>(label: string, options: T[], current: T, set: (v: T) => void) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.append(Object.assign(document.createElement('span'), { textContent: label }));
    for (const option of options) {
      const b = document.createElement('button');
      b.className = `chip${option === current ? ' on' : ''}`;
      b.textContent = option;
      b.onclick = () => set(option);
      row.append(b);
    }
    return row;
  };

  function draw() {
    host.replaceChildren(
      swatches('Skin', SKIN_TONES, look.skin, (skin) => change({ skin })),
      swatches('Shirt', CLOTH_COLORS, look.top, (top) => change({ top })),
      swatches('Bottom', CLOTH_COLORS, look.bottom, (bottom) => change({ bottom })),
      swatches('Hair', HAIR_COLORS, look.hair, (hair) => change({ hair })),
      swatches('Accent', CLOTH_COLORS, look.accent, (accent) => change({ accent })),
      choose('Hair style', HAIR_STYLES, look.hairStyle, (hairStyle) => change({ hairStyle })),
      choose('Outfit', OUTFITS, look.outfit, (outfit) => change({ outfit })),
      (() => {
        const row = document.createElement('div');
        row.className = 'row';
        row.append(Object.assign(document.createElement('span'), { textContent: 'Extras' }));
        for (const extra of EXTRAS) {
          const b = document.createElement('button');
          const on = look.extras.includes(extra);
          b.className = `chip${on ? ' on' : ''}`;
          b.textContent = extra;
          b.onclick = () => change({ extras: on ? look.extras.filter((e) => e !== extra) : [...look.extras, extra] });
          row.append(b);
        }
        return row;
      })(),
    );
  }

  draw();
  return { look: () => look, reset: () => change({ ...PRESETS.cousin, extras: [...PRESETS.cousin.extras] }) };
}
