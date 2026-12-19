// Turns Chrillion's felt renders into webp files:  node tools/convert-chrillion.mjs
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';

const IN = 'tools/_renders', OUT = 'public/assets/chrillion';
mkdirSync(OUT, { recursive: true });
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const WIDTH = { climber: 360, treetop: 900, 'house-a': 420, 'house-b': 440, church: 300, cloud: 620, parachute: 400, gingerbread: 440, planet: 560, summit: 900, coal: 300, tinsel: 300, cane: 260, bell: 300 };
await Promise.all(Object.entries(WIDTH).map(async ([name, width]) => {
  // The climber keeps its frame, so it turns about its middle.
  const picture = name === 'climber' ? sharp(`${IN}/${name}.png`) : sharp(await sharp(`${IN}/${name}.png`).trim({ background: clear, threshold: 10 }).toBuffer());
  const info = await picture.resize({ width }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  console.log(name.padEnd(12), `${info.width}x${info.height}`, `${Math.round(statSync(`${OUT}/${name}.webp`).size / 1024)} KB`);
}));
