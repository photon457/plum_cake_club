import { describe, expect, it } from 'vitest';
import { PRESETS, cleanLook } from '../../shared/appearance';

describe('cleanLook', () => {
  it('keeps a good look as it is', () => {
    expect(cleanLook(PRESETS.cousin)).toEqual(PRESETS.cousin);
  });

  it('replaces anything unsafe or unknown with the default', () => {
    const look = cleanLook({ skin: 'red; background:url(x)', hairStyle: 'mohawk', outfit: 42, extras: ['santa', 'jetpack'], height: 99, girth: 'wide' });
    expect(look.skin).toBe(PRESETS.cousin.skin);
    expect(look.hairStyle).toBe(PRESETS.cousin.hairStyle);
    expect(look.outfit).toBe(PRESETS.cousin.outfit);
    expect(look.extras).toEqual(['santa']);
    expect(look.height).toBe(1.6);
    expect(look.girth).toBe(PRESETS.cousin.girth);
  });

  it('survives nonsense', () => {
    for (const bad of [null, undefined, 7, 'x', []]) expect(cleanLook(bad)).toEqual(cleanLook(PRESETS.cousin));
  });
});
