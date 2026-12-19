// Turns the raw felt renders into the page's webp files:  node tools/convert-felt.mjs
import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs';

const IN = 'tools/_renders', OUT = 'public/assets/landing';
mkdirSync(OUT, { recursive: true });

const save = async (img, name, width, quality = 82) => {
  const info = await img.resize({ width, withoutEnlargement: true }).webp({ quality, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  console.log(name.padEnd(15), `${info.width}x${info.height}`, `${Math.round(statSync(`${OUT}/${name}.webp`).size / 1024)} KB`);
};
const trimmed = async (name) => {
  const { data, info } = await sharp(`${IN}/${name}.png`).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 12 }).raw().toBuffer({ resolveWithObject: true });
  return { data, info, img: () => sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }) };
};

/** Trimmed, then padded so the hanging loop (the topmost thing in the picture) sits exactly on the centre line. */
async function ornament(name, width) {
  const { info, data, img } = await trimmed(name);
  const row = Math.round(info.height * 0.015);
  let sum = 0, n = 0;
  for (let x = 0; x < info.width; x++) if (data[(row * info.width + x) * 4 + 3] > 128) { sum += x; n++; }
  const off = Math.round(2 * (n ? sum / n : info.width / 2) - info.width);
  const pad = img().extend({ left: Math.max(0, -off), right: Math.max(0, off), background: { r: 0, g: 0, b: 0, alpha: 0 } }).png();
  await save(sharp(await pad.toBuffer()), name, width);
}

await save(sharp(`${IN}/appachan.png`), 'appachan', 1150, 80);
await save((await trimmed('sleigh')).img(), 'sleigh', 900);
await save((await trimmed('moon')).img(), 'moon', 480);
await save(sharp(`${IN}/garland.png`), 'garland', 2600, 76);
await save(sharp(`${IN}/bedroom.png`), 'bedroom', 2200, 80);
await save(sharp(`${IN}/bedroom-awake.png`), 'bedroom-awake', 2200, 80);
// Both steps of the walk keep the same frame, or the cousin would jump about.
await save(sharp(`${IN}/cousin-a.png`), 'cousin-a', 700);
await save(sharp(`${IN}/cousin-b.png`), 'cousin-b', 700);
for (const name of ['chimney', 'baubles', 'scroll', 'clock', 'lantern']) await ornament(name, 420);
await save(sharp(`${IN}/digits.png`), 'digits', 2400, 80);
// The rocket stands in the bottle, so the two keep one frame.
await save(sharp(`${IN}/rocket.png`), 'rocket', 360);
await save(sharp(`${IN}/bottle.png`), 'bottle', 360);

// The biscuit tin and its lid keep one frame, so the lid fits.
await save(sharp(`${IN}/tin.png`), 'tin', 900);
await save(sharp(`${IN}/lid.png`), 'lid', 900);
await save(sharp(`${IN}/seal.png`), 'seal', 320);
await save((await trimmed('slip')).img(), 'slip', 360);
// Appachan's face, for the games he hosts.
await save(sharp(await sharp(`${IN}/appachan.png`).resize({ width: 1150 }).extract({ left: 270, top: 90, width: 520, height: 520 }).png().toBuffer()), 'appachan-face', 260);

// Link preview picture.
const bg = sharp({ create: { width: 1200, height: 630, channels: 3, background: '#4d060b' } });
const him = await sharp(`${IN}/appachan.png`).resize({ height: 620 }).toBuffer();
const moon = await sharp(`${IN}/moon.png`).resize({ height: 210 }).toBuffer();
const ride = await sharp(`${IN}/sleigh.png`).resize({ width: 420 }).toBuffer();
await bg.composite([{ input: moon, left: 190, top: 120 }, { input: ride, left: 110, top: 170 }, { input: him, left: 600, top: 10 }]).jpeg({ quality: 84 }).toFile(`${OUT}/og-image.jpg`);
