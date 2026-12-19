import { expect, it } from 'vitest';
import { flight, legs } from './santa';

for (const [w, h, size, x] of [[1280, 760, 512, 934], [390, 844, 320, 195], [844, 390, 338, 616]]) {
  it(`zigzags down and lands facing right at ${w} by ${h}`, () => {
    const spot = { x, y: h * 0.6 }, path = legs(w, h, size, spot);
    const steps = Array.from({ length: 601 }, (_, i) => flight(path, i / 600));
    expect(path.reduce((sum, leg) => sum + leg.share, 0)).toBeCloseTo(1);
    expect(steps[0].x).toBeLessThan(-size / 2); // out of sight
    expect(steps[600]).toMatchObject({ x: expect.closeTo(spot.x), y: expect.closeTo(spot.y), face: 1 });
    const ways = steps.map((s) => Math.sign(s.face)).filter((s, i, all) => s && s !== all[i - 1]);
    expect(ways).toEqual([1, -1, 1, -1, 1]);
    for (let i = 1; i < steps.length; i++) expect(Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y)).toBeLessThan(w * 0.03); // never jumps
  });
}
