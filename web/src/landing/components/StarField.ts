/** A field of stars as plain SVG circles in three groups; CSS twinkles each group, so no per-star scripting runs. */
export function starField(count = 130): string {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const groups: string[][] = [[], [], []];
  for (let i = 0; i < count; i++) {
    const r = (0.07 + rnd() * 0.2).toFixed(2);
    groups[i % 3].push(`<circle cx="${(rnd() * 160).toFixed(2)}" cy="${(rnd() * 90).toFixed(2)}" r="${r}" fill="${i % 7 === 0 ? '#ffd98a' : '#fff'}"/>`);
  }
  return `<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${groups.map((g) => `<g>${g.join('')}</g>`).join('')}</svg>`;
}
