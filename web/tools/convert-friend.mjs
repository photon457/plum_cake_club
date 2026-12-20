// Turns Christmas Friend's felt renders into webp files:  node tools/convert-friend.mjs
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';

const IN = 'tools/_renders', OUT = 'public/assets/friend';
mkdirSync(OUT, { recursive: true });
// The stocking and its trim keep the same frame, so the page can dye one and lay the other on top.
const WIDTH = { letterbox: 1000, stocking: 480, 'stocking-trim': 480, parcel: 560 };
await Promise.all(Object.entries(WIDTH).map(async ([name, width]) => {
  const { data, info } = await sharp(`${IN}/${name}.png`).resize({ width }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // The floor's shadow runs to the edge of the picture; fade it out under the parcels.
  if (name === 'letterbox') for (let y = Math.round(info.height * 0.8); y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const out = Math.hypot((x / info.width - 0.5) / 0.52, (y / info.height - 0.86) / 0.12);
    data[(y * info.width + x) * 4 + 3] *= Math.max(0, Math.min(1, (1 - out) * 4));
  }
  const { width: w, height: h } = await sharp(data, { raw: info }).webp({ quality: 84, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  console.log(name.padEnd(14), `${w}x${h}`, `${Math.round(statSync(`${OUT}/${name}.webp`).size / 1024)} KB`);
}));
