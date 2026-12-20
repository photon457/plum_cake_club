// The world you climb through: one tall night that slides down past your star, from the top of the tree to the Christmas Star.
// A thing at height `h` is level with your star when you are at `h`. `depth` is how fast it slides by: below 1 looks far away.

type Ctx = CanvasRenderingContext2D;
export const TOP = 7000;

/** The places you reach, and the sentence for "you got to ...". */
const PLACES: [number, string][] = [
  [0, 'the top of the tree'], [300, 'the rooftops'], [700, 'the church steeple'], [1100, 'the wool clouds'], [2200, 'Santa’s flight path'],
  [3100, 'the northern lights'], [4400, 'the bauble planets'], [5500, 'gingerbread space'], [6500, 'the edge of the Christmas Star'], [7000, 'the Christmas Star'], [7050, 'somewhere past the Christmas Star'],
];
export const placeAt = (height: number) => PLACES.findLast(([h]) => height >= h)![1];

/** Real heights, on the ruler. */
const MARKS: [number, string][] = [
  [330, 'Eiffel Tower'], [828, 'Burj Khalifa'], [1600, 'Munnar'], [2240, 'Ooty'], [2695, 'Anamudi, top of Kerala'], [3500, 'Leh'],
  [4806, 'Mont Blanc'], [5364, 'Everest Base Camp'], [5895, 'Kilimanjaro'], [7000, 'The Christmas Star'], [7816, 'Nanda Devi'],
];

// Wine all the way up: the site's own red at the window-lit bottom, darker and colder with height, gold round the star.
const SKY: [number, string, string][] = [ // height, top of the screen, bottom of the screen
  [0, '#3a0408', '#8a1a1f'], [700, '#3a0408', '#6b0f16'], [2000, '#2b0410', '#4d060b'], [3200, '#17050f', '#2b0d14'],
  [4600, '#12040d', '#23060f'], [6000, '#17040b', '#34070f'], [7000, '#4a1a12', '#7a2a16'], [8000, '#2a0710', '#5c2014'],
];

const PICTURES = {
  climber: '/assets/chrillion/climber.webp', treetop: '/assets/chrillion/treetop.webp', houseA: '/assets/chrillion/house-a.webp', houseB: '/assets/chrillion/house-b.webp',
  church: '/assets/chrillion/church.webp', cloud: '/assets/chrillion/cloud.webp', parachute: '/assets/chrillion/parachute.webp', gingerbread: '/assets/chrillion/gingerbread.webp',
  planet: '/assets/chrillion/planet.webp', summit: '/assets/chrillion/summit.webp', moon: '/assets/landing/moon.webp', sleigh: '/assets/landing/sleigh.webp',
  rocket: '/assets/landing/rocket.webp', baubles: '/assets/landing/baubles.webp',
};
type Picture = keyof typeof PICTURES;
const art = {} as Record<Picture, HTMLImageElement>;
for (const [name, src] of Object.entries(PICTURES)) { art[name as Picture] = new Image(); art[name as Picture].src = src; }
export const artReady = () => Promise.all(Object.values(art).map((img) => img.decode().catch(() => {})));

/** Everyone's wool. The first is yours. */
export const WOOL = ['#f3c65f', '#e0524a', '#5fae7b', '#e88fa2', '#8fb9d8', '#e98a3c', '#b48ad0', '#d8d2c4'];
const dyed = new Map<string, HTMLCanvasElement>();
function star(colour: string): CanvasImageSource | null {
  const img = art.climber;
  if (!img.complete || !img.naturalWidth) return null;
  let c = dyed.get(colour);
  if (!c) {
    c = document.createElement('canvas');
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    const x = c.getContext('2d')!;
    x.filter = 'brightness(1.25)'; x.drawImage(img, 0, 0); x.filter = 'none';
    x.globalCompositeOperation = 'multiply'; x.fillStyle = colour; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(img, 0, 0);
    dyed.set(colour, c);
  }
  return c;
}

/** Scenery: where it is, how wide (in units), and how it moves. `x` runs from -1 to 1 across the scene. */
interface Thing { pic: Picture; h: number; x: number; size: number; depth: number; turn?: number; sway?: number; drift?: number; alpha?: number; flip?: boolean }
const THINGS: Thing[] = [
  { pic: 'moon', h: 2650, x: 0.42, size: 0.62, depth: 0.5 },
  { pic: 'cloud', h: 1080, x: -0.75, size: 0.6, depth: 0.7, drift: 14, alpha: 0.9 },
  { pic: 'parachute', h: 900, x: 0.68, size: 0.3, depth: 0.95, sway: 0.1 },
  { pic: 'cloud', h: 1420, x: 0.62, size: 0.75, depth: 0.85, drift: -18, flip: true },
  { pic: 'cloud', h: 1800, x: -0.55, size: 0.85, depth: 1.1, drift: 20 },
  { pic: 'parachute', h: 2030, x: -0.66, size: 0.22, depth: 0.8, sway: 0.13 },
  { pic: 'cloud', h: 2130, x: 0.75, size: 0.5, depth: 0.7, drift: 12, alpha: 0.85 },
  { pic: 'rocket', h: 4000, x: -0.62, size: 0.26, depth: 0.9, turn: -0.35, sway: 0.03 },
  { pic: 'planet', h: 4650, x: 0.55, size: 0.6, depth: 0.75, sway: 0.04 },
  { pic: 'baubles', h: 5150, x: -0.6, size: 0.34, depth: 0.9, sway: 0.05 },
  { pic: 'gingerbread', h: 5750, x: 0.58, size: 0.38, depth: 0.95, sway: 0.16 },
  { pic: 'planet', h: 6150, x: -0.72, size: 0.26, depth: 0.6, sway: 0.05, turn: 0.5 },
  { pic: 'parachute', h: 7500, x: 0.6, size: 0.24, depth: 0.95, sway: 0.1 },
  { pic: 'gingerbread', h: 7950, x: -0.6, size: 0.24, depth: 0.8, sway: 0.2, turn: 0.4 },
];

export interface Climber { name: string; height: number; colour: string; hop: number }
export interface View {
  w: number; h: number;
  /** Where your star is on the screen, and how far the scene reaches to either side of it. */
  x: number; y: number; reach: number;
  height: number; time: number; still: boolean;
  /** Metres still to go: the star stretches and sparkles while it rises. */
  rising: number;
  /** Yours first. */
  climbers: Climber[];
  ruler: boolean;
  /** Whether he crosses the sky. Not while he is busy visiting. */
  santa: boolean;
  lantern: boolean;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => { const [p, q] = [rgb(a), rgb(b)]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join()})`; };
/** A fixed "random" number for item `i`, so things stay put between frames. */
const scatter = (i: number) => { const n = Math.sin(i * 127.1) * 43758.5453; return n - Math.floor(n); };
const within = (height: number, from: number, to: number, edge: number) => Math.max(0, Math.min(1, (height - from) / edge, (to - height) / edge));
const wrap = (n: number, size: number) => ((n % size) + size) % size;

function glow(c: Ctx, x: number, y: number, r: number, colour: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  const [red, green, blue] = rgb(colour);
  g.addColorStop(0, `rgba(${red},${green},${blue},${alpha})`); g.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function drawClimb(c: Ctx, v: View) {
  const { w, h, x: cx, y: cy, reach, height, time: t, still } = v;
  const unit = Math.min(w * 0.8, h * 0.62, 640);
  const metre = h / 900; // pixels to a metre
  /** Beside words on the left, nothing strays over them. */
  const clear = (x: number, width: number) => (cx > w * 0.6 ? Math.max(x, w * 0.5 + width * 0.42) : x);
  const yOf = (at: number, depth = 1) => cy + (height - at) * metre * depth;
  const picture = (pic: Picture, x: number, y: number, width: number, turn = 0, alpha = 1, flip = false) => {
    const img = art[pic];
    if (!img.complete || !img.naturalWidth) return;
    const tall = (width * img.naturalHeight) / img.naturalWidth;
    if (y < -tall || y > h + tall) return;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); if (turn) c.rotate(turn); if (flip) c.scale(-1, 1);
    c.drawImage(img, -width / 2, -tall / 2, width, tall); c.restore();
  };

  // Sky
  const i = Math.max(1, SKY.findIndex(([at]) => at >= height) < 0 ? SKY.length - 1 : SKY.findIndex(([at]) => at >= height));
  const [[h0, top0, low0], [h1, top1, low1]] = [SKY[i - 1], SKY[i]];
  const part = Math.max(0, Math.min(1, (height - h0) / (h1 - h0)));
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, mix(top0, top1, part)); sky.addColorStop(1, mix(low0, low1, part));
  c.fillStyle = sky; c.fillRect(0, 0, w, h);

  // Far stars, thicker the higher you are
  const many = Math.round(40 + 150 * Math.min(1, height / 4000));
  for (let k = 0; k < many; k++) {
    const twinkle = still ? 0.7 : 0.55 + 0.45 * Math.sin(t * (0.6 + scatter(k + 900)) + k);
    c.globalAlpha = (0.25 + 0.75 * scatter(k + 300)) * twinkle * (0.35 + 0.65 * Math.min(1, height / 2500));
    c.fillStyle = k % 5 ? '#ffe9cf' : '#ffc873';
    const r = 0.7 + 1.7 * scatter(k + 600) ** 3;
    c.beginPath(); c.arc(scatter(k) * w, wrap(scatter(k + 50) * h * 1.2 + height * metre * 0.06, h * 1.2) - h * 0.1, r, 0, 7); c.fill();
  }
  c.globalAlpha = 1;

  // Northern lights: curtains of green and gold
  const lights = within(height, 2700, 4600, 600);
  if (lights > 0) {
    c.save(); c.globalCompositeOperation = 'screen';
    for (let band = 0; band < 3; band++) {
      const step = Math.max(9, Math.round(w / 110));
      for (let px = -step; px < w + step; px += step) {
        const a = px / w * 5 + band * 2.1 + (still ? 0 : t * (0.16 + band * 0.05));
        const base = yOf(3500 + band * 190, 0.35) + Math.sin(a) * h * 0.07 + Math.sin(a * 2.3 + band) * h * 0.035;
        const tall = h * (0.3 + 0.14 * Math.sin(a * 1.7 + band * 4));
        const g = c.createLinearGradient(0, base - tall, 0, base);
        const strength = lights * (0.17 + 0.1 * Math.sin(a * 3.1));
        const [r1, g1, b1] = band === 1 ? [224, 174, 85] : [70, 170, 110];
        g.addColorStop(0, `rgba(${r1},${g1},${b1},0)`); g.addColorStop(0.8, `rgba(${r1},${g1},${b1},${strength})`); g.addColorStop(1, `rgba(${r1},${g1},${b1},0)`);
        c.fillStyle = g; c.fillRect(px, base - tall, step, tall);
      }
    }
    c.restore();
  }

  // The Christmas Star, big and lit from inside
  const summitY = yOf(TOP + 40, 0.9) - unit * 0.1;
  if (height > 5600) {
    glow(c, cx, summitY, unit * 1.5, '#ffc458', 0.5 * within(height, 5600, 9000, 900));
    picture('summit', cx, summitY, unit * 0.95, still ? 0 : Math.sin(t * 0.22) * 0.06);
  }

  THINGS.forEach((thing, k) => {
    const y = yOf(thing.h, thing.depth);
    if (y < -unit || y > h + unit) return;
    const x = clear(cx + thing.x * reach, unit * thing.size) + (still || !thing.drift ? 0 : Math.sin(t * 0.1 + k) * thing.drift);
    const bob = still || !thing.sway ? 0 : Math.sin(t * 0.7 + k * 2);
    if (thing.pic === 'moon') glow(c, x, y, unit * 0.7, '#ffdca0', 0.3);
    picture(thing.pic, x, y + bob * 7, unit * thing.size, (thing.turn ?? 0) + bob * (thing.sway ?? 0), thing.alpha, thing.flip);
  });

  // Santa crosses in front of the moon
  if (v.santa && height > 1700 && height < 3600) {
    const lap = still ? 0.55 : wrap(t / 17, 1);
    picture('sleigh', cx - reach * (cx > w * 0.6 ? 0.6 : 1.5) + lap * reach * (cx > w * 0.6 ? 2.6 : 3), yOf(2600, 0.85) + Math.sin(lap * 9) * 14, unit * 0.7, -0.04);
  }

  // The village and the tree, where everyone starts
  const ground = cy + unit * 0.8 + height * metre;
  if (ground < h + unit * 1.3) {
    const far = cy + unit * 0.74 + height * metre * 0.8;
    c.fillStyle = '#7d1d20';
    c.beginPath(); c.moveTo(0, h); for (let px = 0; px <= w + 20; px += 20) c.lineTo(px, far - 34 + Math.sin(px * 0.006 + 1) * 18); c.lineTo(w, h); c.fill(); if (far < h) c.fillRect(0, far, w, h - far);
    glow(c, cx, ground - unit * 0.3, unit * 1.2, '#ffb45e', 0.28);
    const onHill = (pic: Picture, x: number, size: number) => picture(pic, clear(cx + x * reach, unit * size * 1.3), far - 18 - (unit * size * art[pic].naturalHeight / (art[pic].naturalWidth || 1)) / 2, unit * size);
    onHill('church', 0.84, 0.21); onHill('houseB', -0.7, 0.27); onHill('houseA', 0.5, 0.27);
    const snow = c.createLinearGradient(0, ground - 60, 0, ground + unit * 0.5);
    snow.addColorStop(0, '#f2ddc8'); snow.addColorStop(1, '#b98876');
    c.fillStyle = snow;
    c.beginPath(); c.moveTo(0, h + 2); for (let px = 0; px <= w + 20; px += 20) c.lineTo(px, ground - 26 + Math.sin(px * 0.0048 + 4) * 15 + Math.sin(px * 0.013) * 5); c.lineTo(w, h + 2); c.fill();
    if (ground < h) c.fillRect(0, ground, w, h - ground);
    c.fillStyle = '#5a1c1840'; c.beginPath(); c.ellipse(cx, ground - 4, unit * 0.3, unit * 0.035, 0, 0, 7); c.fill();
    const tree = unit * 0.6, tall = tree * 1.361;
    picture('treetop', cx, ground - tall / 2, tree);
  }

  if (v.ruler) drawRuler(c, w, h, yOf, height);

  // Friends, then you
  const spread = [0, -0.52, 0.52, -0.3, 0.3, -0.74, 0.74, -0.14];
  const size = Math.max(64, unit * 0.23);
  v.climbers.map((who, k) => ({ who, k })).reverse().forEach(({ who, k }) => {
    const mine = k === 0;
    const s = mine ? size : size * 0.72;
    let y = yOf(who.height);
    const x = cx + spread[k] * reach;
    const ceiling = h > w ? 118 : 74; // below the top bar
    const off = !mine && (y < ceiling || y > h - 60);
    if (off) y = y < ceiling ? ceiling : h - 60;
    if (mine && v.rising > 4 && !still) {
      for (let n = 0; n < 26; n++) {
        const age = wrap(t * 1.4 + scatter(n), 1);
        c.globalAlpha = (1 - age) * Math.min(1, v.rising / 80); c.fillStyle = n % 3 ? '#ffd27a' : '#fff4e0';
        c.beginPath(); c.arc(x + (scatter(n + 40) - 0.5) * s * (0.5 + age), y + s * 0.4 + age * 190, (1 - age) * 3.6, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    }
    glow(c, x, y, s * 1.35, mine && v.lantern ? '#ffd27a' : '#ffc873', mine ? (v.lantern ? 0.75 : 0.36) : 0.2);
    const wool = star(who.colour);
    const stretch = mine ? Math.min(0.16, v.rising / 2600) : 0;
    const hop = still ? 0 : Math.abs(Math.sin(who.hop * Math.PI * 3)) * who.hop * s * 0.45;
    if (wool) {
      c.save(); c.globalAlpha = off ? 0.6 : 1; c.translate(x, y - hop + (still ? 0 : Math.sin(t * 1.3 + k * 1.9) * 4));
      c.rotate(still ? 0 : Math.sin(t * 0.9 + k) * 0.07 + Math.sin(who.hop * 20) * who.hop * 0.3); c.scale(1 - stretch * 0.6, 1 + stretch);
      c.drawImage(wool, -s / 2, -s / 2, s, s); c.restore();
    }
    if (v.climbers.length > 1) {
      c.font = `700 ${mine ? 17 : 15}px "Alegreya Sans", sans-serif`; c.textAlign = 'center';
      const label = off && v.climbers.length < 5 ? `${who.name}, ${Math.round(who.height).toLocaleString('en')} m` : mine ? 'You' : who.name;
      const below = y + s * 0.5 + 18 + (v.climbers.length > 4 && [2, 3, 5, 7].includes(k) ? 17 : 0); // in two rows when it's crowded
      c.lineWidth = 4; c.strokeStyle = '#2a0408c0'; c.strokeText(label, x, below); c.fillStyle = '#f9ead6'; c.fillText(label, x, below);
    }
  });

  // Snow, until you are above the clouds
  const snowing = 1 - Math.min(1, Math.max(0, height - 900) / 1300);
  if (snowing > 0 && !still) {
    c.fillStyle = '#fff6ea';
    for (let k = 0; k < 90; k++) {
      const near = 0.4 + scatter(k + 70);
      c.globalAlpha = snowing * 0.65 * near;
      c.beginPath();
      c.arc(wrap(scatter(k) * w + Math.sin(t * 0.5 + k) * 22, w), wrap(scatter(k + 20) * h + t * 34 * near + height * metre * near, h + 10) - 5, 1 + 1.7 * near, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}

function drawRuler(c: Ctx, w: number, h: number, yOf: (m: number) => number, height: number) {
  const x = w - 12;
  c.textAlign = 'right'; c.textBaseline = 'middle'; c.lineWidth = 1.5;
  const first = Math.max(0, Math.floor((height - 700) / 100) * 100);
  for (let m = first; m < height + 1000; m += 100) {
    const y = yOf(m);
    if (y < -10 || y > h + 10) continue;
    const big = m % 500 === 0;
    c.strokeStyle = big ? '#f9ead6b0' : '#f9ead650';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x - (big ? 18 : 9), y); c.stroke();
    if (big && m && !MARKS.some(([at]) => Math.abs(at - m) < 60)) { c.font = '700 14px "Alegreya Sans", sans-serif'; c.fillStyle = '#f9ead6b0'; c.fillText(m.toLocaleString('en'), x - 24, y); }
  }
  for (const [m, name] of MARKS) {
    const y = yOf(m);
    if (y < 60 || y > h + 10) continue;
    const passed = height >= m;
    c.font = '16px "Alegreya Sans", sans-serif'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#2a0408e6'; c.fillStyle = passed ? '#e0ae55' : '#e9c3b1';
    const label = `${name}, ${m.toLocaleString('en')} m`;
    c.strokeText(label, x - 30, y); c.fillText(label, x - 30, y);
    c.fillRect(x - 24, y - 1, 24, 2);
  }
  c.textBaseline = 'alphabetic';
}
