// Turns Find the Grinch's felt renders into webp files:  node tools/convert-grinch.mjs
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';

const IN = 'tools/_renders', OUT = 'public/assets/grinch';
mkdirSync(OUT, { recursive: true });
// The snowman's parts and the box's keep their frames, so the page can stack them.
const WIDTH = { 'snowman-body': 560, 'snowman-scarf': 560, 'snowman-head': 560, 'snowman-cross': 560, 'grinch-mask': 560, 'secret-box': 720, 'secret-lid': 720, grinch: 900 };
await Promise.all(Object.entries(WIDTH).map(async ([name, width]) => {
  const { data, info } = await sharp(`${IN}/${name}.png`).resize({ width }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // The floor's shadow runs to the edge of the picture; fade it out under his feet.
  if (name === 'grinch') for (let y = Math.round(info.height * 0.76); y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const out = Math.hypot((x / info.width - 0.6) / 0.36, (y / info.height - 0.86) / 0.12);
    data[(y * info.width + x) * 4 + 3] *= Math.max(0, Math.min(1, (1 - out) * 3));
  }
  const { width: w, height: h } = await sharp(data, { raw: info }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  console.log(name.padEnd(14), `${w}x${h}`, `${Math.round(statSync(`${OUT}/${name}.webp`).size / 1024)} KB`);
}));
