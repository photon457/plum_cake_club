// Draws the whole climb in code: one tall world that slides down past the star.
// A thing at height `h` is level with the star when the star is at `h`. `depth` is how fast it slides past:
// below 1 looks far away, above 1 looks close.

type Ctx = CanvasRenderingContext2D;
export const TOP = 7000;
const VIEW = 800; // the screen is always this many units tall
const STAR_Y = 270;
const TAU = Math.PI * 2;

const SKY: [number, string][] = [ // height, colour
  [-500, '#34508a'], [0, '#20386f'], [1000, '#16285a'], [2400, '#101d4a'], [3400, '#0b2a45'],
  [4400, '#0a1a38'], [5200, '#070b22'], [7000, '#0d0820'], [7600, '#2a1436'],
];
export const PLACES: [number, string][] = [
  [0, 'Above the Christmas tree'], [250, 'Over the rooftops'], [700, 'In the snow clouds'], [1900, "Santa's flight path"],
  [3100, 'The northern lights'], [4700, 'Deep space'], [6700, 'The Christmas Star'],
];
export const placeAt = (height: number) => PLACES.findLast(([h]) => height >= h)?.[1] ?? PLACES[0][1];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function skyColour(height: number): string {
  const i = SKY.findIndex(([h]) => h > height);
  if (i === 0) return SKY[0][1];
  if (i < 0) return SKY[SKY.length - 1][1];
  const [[h0, a], [h1, b]] = [SKY[i - 1], SKY[i]];
  const [from, to] = [rgb(a), rgb(b)];
  return `rgb(${from.map((v, k) => Math.round(v + ((to[k] - v) * (height - h0)) / (h1 - h0))).join()})`;
}
/** A fixed "random" number for item `i`, so scenery stays put between frames. */
const scatter = (i: number) => { const n = Math.sin(i * 127.1) * 43758.5453; return n - Math.floor(n); };
/** 0 outside from..to, 1 well inside, with a soft edge. */
const within = (height: number, from: number, to: number, edge: number) =>
  Math.max(0, Math.min(1, (height - from) / edge, (to - height) / edge));

function circle(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function shape(c: Ctx, fill: string, ...points: number[]) {
  c.fillStyle = fill; c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath(); c.fill();
}
function starShape(c: Ctx, r: number, tips: number, waist: number, fill: string | CanvasGradient) {
  c.fillStyle = fill; c.beginPath();
  for (let i = 0; i < tips * 2; i++) {
    const a = (i * Math.PI) / tips - Math.PI / 2;
    const d = i % 2 ? r * waist : r;
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath(); c.fill();
}
function glow(c: Ctx, x: number, y: number, r: number, colour: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  const [red, green, blue] = rgb(colour);
  g.addColorStop(0, `rgba(${red},${green},${blue},${alpha})`);
  g.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  circle(c, x, y, r, g);
}

// ---- Scenery. Each is drawn around 0,0.

function cloud(c: Ctx, size: number, alpha: number) {
  c.globalAlpha = alpha;
  c.fillStyle = '#dfe8fa'; c.beginPath(); // one path, so overlaps do not show through
  for (const [x, y, r] of [[-70, 8, 34], [-32, -14, 46], [22, -22, 54], [70, 0, 40], [0, 14, 44]]) {
    c.moveTo((x + r) * size, y * size); c.arc(x * size, y * size, r * size, 0, TAU);
  }
  c.roundRect(-104 * size, 8 * size, 214 * size, 44 * size, 22 * size);
  c.fill();
  c.globalAlpha = 1;
}

function tree(c: Ctx, t: number) { // the top of the tree is at 0,0
  c.fillStyle = '#4a2c1d'; c.fillRect(-14, 290, 28, 50);
  const tiers = [[20, 70, 48], [60, 135, 82], [110, 210, 116], [175, 300, 150]];
  for (const [top, bottom, half] of [...tiers].reverse()) {
    shape(c, '#17503a', 0, top - 18, half, bottom, -half, bottom);
    shape(c, '#1f6b4c', 0, top - 18, half * 0.35, bottom, -half, bottom);
    c.fillStyle = '#f3f7ff'; c.beginPath(); // snow on the branch ends
    c.moveTo(-half, bottom);
    for (let i = 0; i < 6; i++) c.quadraticCurveTo(-half + (half / 3) * (i + 0.5), bottom + 13, -half + (half / 3) * (i + 1), bottom);
    c.lineTo(half * 0.9, bottom - 9); c.lineTo(-half * 0.9, bottom - 9); c.closePath(); c.fill();
  }
  const colours = ['#ffc94d', '#e2394a', '#7fd0ff', '#ff9d5c'];
  for (let i = 0; i < 26; i++) {
    const y = 50 + i * 9.4;
    const x = Math.sin(i * 2.4) * (y * 0.36);
    const colour = colours[i % 4];
    glow(c, x, y, 13, colour, 0.35 + 0.3 * Math.sin(t * 2 + i * 1.7));
    circle(c, x, y, 4.2, colour);
  }
}

function town(c: Ctx, width: number, row: number) { // ground line at y = 0
  const [wall, roof, step] = row ? [['#5b3350', '#3f3f6e', '#6b3b3f'], '#e9f0ff', 150] : [['#2c3c70', '#2a3666', '#303f76'], '#8fa4d4', 112];
  const count = Math.ceil(width / step / 2) + 1;
  for (let i = -count; i <= count; i++) {
    const n = i * 3 + row * 50 + 500;
    const x = i * step + (scatter(n) - 0.5) * 30;
    if (row && Math.abs(x) < 190) continue; // leave the square around the tree open
    const w = 78 + scatter(n + 1) * 34;
    const h = 62 + scatter(n + 2) * 62;
    c.fillStyle = wall[((i % 3) + 3) % 3]; c.fillRect(x - w / 2, -h, w, h + 6);
    c.fillStyle = wall[0]; c.fillRect(x + w * 0.2, -h - 46, 13, 34);
    shape(c, roof as string, x - w / 2 - 9, -h + 3, x, -h - 44, x + w / 2 + 9, -h + 3);
    for (let k = 0; k < 4; k++) {
      if (scatter(n + k * 7) < 0.25) continue; // someone is asleep
      const [wx, wy] = [x - w * 0.26 + (k % 2) * w * 0.34, -h + 14 + (k >> 1) * 28];
      c.fillStyle = row ? '#ffd877' : '#c9a860'; c.fillRect(wx, wy, 14, 17);
    }
  }
}

function moon(c: Ctx) {
  glow(c, 0, 0, 300, '#fff1c9', 0.28);
  circle(c, 0, 0, 130, '#fbeec6');
  for (const [x, y, r] of [[-46, -34, 24], [38, 22, 33], [-18, 58, 15], [58, -54, 13]]) circle(c, x, y, r, '#efdcab');
}

function sleigh(c: Ctx, t: number) { // flying right; Santa at 0,0
  const ink = '#1a1330';
  c.strokeStyle = ink; c.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    const x = 84 + i * 50;
    const y = -8 - i * 7 + Math.sin(t * 5 + i) * 3;
    const kick = Math.sin(t * 9 + i * 1.3) * 7;
    c.fillStyle = ink;
    c.beginPath(); c.ellipse(x, y, 17, 8, -0.15, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(x + 21, y - 13, 8, 5, 0.3, 0, TAU); c.fill();
    c.beginPath();
    c.moveTo(x + 12, y - 3); c.lineTo(x + 19, y - 12);
    for (const [from, swing] of [[-11, kick], [-7, -kick], [9, kick], [12, -kick]]) { c.moveTo(x + from, y + 4); c.lineTo(x + from + swing, y + 21); }
    c.moveTo(x + 18, y - 17); c.lineTo(x + 12, y - 31); c.moveTo(x + 15, y - 24); c.lineTo(x + 22, y - 30);
    c.moveTo(x - 17, y); c.lineTo(x - 40, y + 6); // harness
    c.stroke();
    if (i === 3) { glow(c, x + 29, y - 11, 22, '#ff3b3b', 0.8); circle(c, x + 29, y - 11, 3.5, '#ff4d4d'); }
  }
  c.fillStyle = '#b3202c'; c.beginPath();
  c.moveTo(-58, -26); c.quadraticCurveTo(-52, 2, -24, 2); c.lineTo(34, 2); c.quadraticCurveTo(48, -2, 44, -24);
  c.quadraticCurveTo(28, -4, 2, -8); c.lineTo(-36, -10); c.closePath(); c.fill();
  c.strokeStyle = '#ffc94d'; c.lineWidth = 3.5; c.beginPath();
  c.moveTo(-50, 14); c.lineTo(44, 14); c.quadraticCurveTo(60, 13, 58, 0); c.moveTo(-30, 2); c.lineTo(-30, 14); c.moveTo(26, 2); c.lineTo(26, 14); c.stroke();
  circle(c, -32, -26, 22, '#7c5230'); // sack
  c.fillStyle = '#d63040'; c.beginPath(); c.roundRect(-9, -38, 26, 34, 10); c.fill();
  circle(c, 5, -45, 9, '#f6cfae'); circle(c, 8, -39, 8, '#fff');
  shape(c, '#d63040', -5, -50, 14, -50, -10, -68); circle(c, -10, -68, 4, '#fff');
  c.fillStyle = '#fff'; c.fillRect(-6, -53, 21, 5);
}

function parachuteGift(c: Ctx, box: string, ribbon: string) {
  c.strokeStyle = '#ffffffaa'; c.lineWidth = 1.5; c.beginPath();
  for (const x of [-42, -14, 14, 42]) { c.moveTo(x, -56); c.lineTo(x / 4, 0); }
  c.stroke();
  c.fillStyle = '#fff6e3'; c.beginPath(); c.arc(0, -56, 44, Math.PI, 0); c.fill();
  c.fillStyle = box; c.beginPath(); c.ellipse(0, -56, 15, 44, 0, Math.PI, 0); c.fill();
  c.fillRect(-18, 0, 36, 32);
  c.fillStyle = ribbon; c.fillRect(-4, 0, 8, 32); c.fillRect(-18, 11, 36, 7);
}

function baublePlanet(c: Ctx, r: number, colour: string, shade: string, ring?: string) {
  glow(c, 0, 0, r * 1.7, colour, 0.25);
  circle(c, 0, 0, r, colour);
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip();
  c.strokeStyle = shade; c.lineWidth = r * 0.17;
  for (const y of [-0.45, 0.05, 0.55]) {
    c.beginPath();
    for (let i = 0; i <= 8; i++) c.lineTo(-r + (i * r) / 4, y * r + (i % 2 ? r * 0.13 : -r * 0.13));
    c.stroke();
  }
  c.globalAlpha = 0.3; circle(c, r * 0.5, r * 0.4, r, shade); c.globalAlpha = 1;
  c.restore();
  c.globalAlpha = 0.55; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-r * 0.42, -r * 0.45, r * 0.2, r * 0.11, -0.8, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.fillStyle = '#e8b84a'; c.fillRect(-r * 0.15, -r * 1.14, r * 0.3, r * 0.2);
  c.strokeStyle = '#e8b84a'; c.lineWidth = 3; c.beginPath(); c.arc(0, -r * 1.24, r * 0.12, 0, TAU); c.stroke();
  if (ring) { c.strokeStyle = ring; c.lineWidth = r * 0.13; c.beginPath(); c.ellipse(0, 0, r * 1.6, r * 0.42, -0.25, -0.35, Math.PI + 0.35); c.stroke(); }
}

function gingerbreadAstronaut(c: Ctx, t: number) {
  c.rotate(Math.sin(t * 0.5) * 0.35);
  c.strokeStyle = '#b87333'; c.lineWidth = 19; c.lineCap = 'round'; c.beginPath();
  c.moveTo(-32, -4); c.lineTo(32, -10); c.moveTo(-5, 18); c.lineTo(-17, 46); c.moveTo(5, 18); c.lineTo(17, 46); c.stroke();
  c.fillStyle = '#b87333'; c.beginPath(); c.roundRect(-16, -16, 32, 44, 14); c.fill();
  circle(c, 0, -32, 21, '#b87333');
  circle(c, -7, -35, 2.6, '#fff'); circle(c, 7, -35, 2.6, '#fff');
  c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, -31, 9, 0.4, Math.PI - 0.4); c.stroke();
  circle(c, 0, -3, 3.5, '#e2394a'); circle(c, 0, 10, 3.5, '#4fbf87');
  c.globalAlpha = 0.25; circle(c, 0, -32, 30, '#bfe6ff'); c.globalAlpha = 1;
  c.strokeStyle = '#e6f5ff'; c.lineWidth = 3; c.beginPath(); c.arc(0, -32, 30, 0, TAU); c.stroke();
  c.lineCap = 'butt';
}

function candyRocket(c: Ctx, t: number) {
  c.rotate(0.5);
  shape(c, '#ffb03b', -11, 50, 11, 50, 0, 86 + Math.sin(t * 25) * 10);
  shape(c, '#1f6b4c', -16, 20, -34, 56, -14, 48); shape(c, '#1f6b4c', 16, 20, 34, 56, 14, 48);
  c.save(); c.beginPath(); c.moveTo(-17, 50); c.lineTo(-17, -20); c.quadraticCurveTo(-13, -56, 0, -68); c.quadraticCurveTo(13, -56, 17, -20); c.lineTo(17, 50); c.clip();
  c.fillStyle = '#fff'; c.fillRect(-20, -70, 40, 122);
  for (let y = -80; y < 70; y += 26) shape(c, '#d63040', -20, y + 20, 20, y, 20, y + 13, -20, y + 33);
  c.restore();
  circle(c, 0, -20, 9, '#ffc94d'); circle(c, 0, -20, 6, '#16285a');
}

function christmasStar(c: Ctx, t: number) {
  glow(c, 0, 0, 620, '#ffdf8a', 0.75);
  c.save(); c.rotate(t * 0.04); c.globalAlpha = 0.16; starShape(c, 760, 12, 0.12, '#fff3c4'); c.restore();
  c.save(); c.scale(0.62, 1); starShape(c, 330, 4, 0.14, '#fff6d8'); c.restore();
  c.save(); c.rotate(Math.PI / 4); starShape(c, 150, 4, 0.2, '#ffe9a6'); c.restore();
  glow(c, 0, 0, 120, '#ffffff', 1);
}

interface Thing { h: number; depth: number; x: number; reach: number; draw: (c: Ctx, t: number, width: number) => void } // x: -0.5 left edge .. 0.5 right edge
const CLOUDS: Thing[] = Array.from({ length: 22 }, (_, i) => {
  const depth = 0.55 + scatter(i) * 0.95;
  const size = 0.6 + depth * 0.9;
  return {
    h: 560 + i * 66, depth, x: ((i % 2 ? 1 : -1) * (0.12 + scatter(i + 40) * 0.42)), reach: 130 * size,
    draw: (c: Ctx, t: number) => { c.translate(Math.sin(t * 0.12 + i) * 26, 0); cloud(c, size, 0.25 + depth * 0.4); },
  };
}).sort((a, b) => a.depth - b.depth);

const THINGS: Thing[] = [
  { h: 2500, depth: 0.4, x: 0.2, reach: 300, draw: moon },
  { h: -560, depth: 0.55, x: 0, reach: 200, draw: (c, _t, w) => { c.fillStyle = '#4a5f9c'; c.beginPath(); c.moveTo(-w, 500); for (let x = -w; x <= w; x += 40) c.lineTo(x, Math.sin(x * 0.008 + 1) * 34 + Math.sin(x * 0.021) * 14); c.lineTo(w, 500); c.fill(); } },
  { h: -420, depth: 0.75, x: 0, reach: 200, draw: (c, _t, w) => { town(c, w, 0); c.fillStyle = '#a9bbe6'; c.fillRect(-w, 0, w * 2, 900); } },
  { h: -338, depth: 1, x: 0, reach: 200, draw: (c, _t, w) => { c.fillStyle = '#e9f0ff'; c.beginPath(); c.ellipse(0, 460, w * 1.1 + 500, 470, 0, 0, TAU); c.fill(); town(c, w, 1); } },
  { h: 0, depth: 1, x: 0, reach: 360, draw: tree },
  ...CLOUDS,
  { h: 1330, depth: 1, x: -0.28, reach: 110, draw: (c, t) => { c.rotate(Math.sin(t) * 0.1); parachuteGift(c, '#d63040', '#ffc94d'); } },
  { h: 1960, depth: 1.1, x: 0.3, reach: 110, draw: (c, t) => { c.rotate(Math.sin(t + 2) * 0.1); parachuteGift(c, '#1f6b4c', '#fff6e3'); } },
  { h: 2560, depth: 0.7, x: 0, reach: 90, draw: (c, t, w) => { const run = w + 700; c.translate(((t * 60 + run * 0.35) % run) - run / 2, Math.sin(t * 1.3) * 12); sleigh(c, t); } },
  { h: 5050, depth: 0.7, x: -0.3, reach: 130, draw: (c) => baublePlanet(c, 74, '#c8323f', '#8f1c2a') },
  { h: 5420, depth: 1, x: 0.3, reach: 100, draw: gingerbreadAstronaut },
  { h: 5780, depth: 0.8, x: 0.27, reach: 190, draw: (c) => baublePlanet(c, 92, '#2f8f68', '#1b5c44', '#ffc94d') },
  { h: 6060, depth: 1.1, x: -0.3, reach: 110, draw: candyRocket },
  { h: 6400, depth: 0.6, x: 0.32, reach: 110, draw: (c) => baublePlanet(c, 52, '#4b7fd6', '#e9f0ff') },
  { h: 7090, depth: 1, x: 0, reach: 780, draw: christmasStar },
];

function aurora(c: Ctx, width: number, height: number, t: number) {
  const strength = within(height, 2800, 5000, 600);
  if (!strength) return;
  c.globalCompositeOperation = 'lighter';
  for (let band = 0; band < 3; band++) {
    const colour = ['70,255,170', '80,200,255', '190,110,255'][band];
    const slide = (height - 3900) * (0.16 + band * 0.06);
    for (let x = -width / 2; x < width / 2; x += 4) {
      const y = 190 + band * 85 + slide + Math.sin(x * 0.007 + t * 0.25 + band * 2) * 62 + Math.sin(x * 0.019 - t * 0.4) * 22;
      const tall = 190 + Math.sin(x * 0.03 + t * 0.7 + band) * 60;
      const g = c.createLinearGradient(0, y - tall, 0, y + 24);
      const alpha = strength * (0.2 + 0.09 * Math.sin(x * 0.05 + t + band));
      g.addColorStop(0, `rgba(${colour},0)`); g.addColorStop(0.82, `rgba(${colour},${alpha.toFixed(3)})`); g.addColorStop(1, `rgba(${colour},0)`);
      c.fillStyle = g; c.fillRect(x, y - tall, 4, tall + 24);
    }
  }
  c.globalCompositeOperation = 'source-over';
}

type Paper = [edge: string, fill: string, facet: string];
export const PAPERS: Paper[] = [ // the player's own star, then their friends'
  ['#d98e1f', '#ffd35a', '#fff0b3'], ['#8f1c2a', '#e2485a', '#f79aa5'], ['#1b5c44', '#45b183', '#a6e3c8'], ['#2b5299', '#6da3f2', '#c4dbff'],
];
function paperStar(c: Ctx, r: number, [edge, fill, facet]: Paper) {
  starShape(c, r + 5, 5, 0.46, edge);
  starShape(c, r, 5, 0.46, fill);
  for (let i = 0; i < 5; i++) { // folded facets
    const a = (i * TAU) / 5 - Math.PI / 2;
    shape(c, facet, 0, 0, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + Math.PI / 5) * r * 0.46, Math.sin(a + Math.PI / 5) * r * 0.46);
  }
}

export interface Friend { name: string; height: number }
/** A friend's star, level with its height, or held at the edge with the distance when it is out of sight. */
function friendStar(c: Ctx, { name, height }: Friend, i: number, mine: number, width: number, t: number) {
  const gap = height - mine;
  const side = Math.min(width, 900);
  c.save();
  c.translate([-0.33, 0.33, 0.2][i] * side, Math.max(130, Math.min(390, STAR_Y - 8 - gap)) + (i === 2 ? 62 : 0) + Math.sin(t * 1.3 + i * 2) * 3);
  glow(c, 0, 0, 44, PAPERS[i + 1][1], 0.5);
  paperStar(c, 15, PAPERS[i + 1]);
  c.font = 'bold 14px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.shadowColor = '#0b1430'; c.shadowBlur = 4;
  c.fillText(name, 0, 37);
  if (Math.abs(gap) >= 5) c.fillText(`${gap > 0 ? '+' : '−'}${Math.round(Math.abs(gap)).toLocaleString('en')} m`, 0, 54);
  c.restore();
}

/** `height` is in metres. `speed` (metres left to climb) stretches the star's tail. `still` drops the moving extras. */
export function drawSky(c: Ctx, pixelWidth: number, pixelHeight: number, height: number, t: number, speed = 0, still = false, friends: Friend[] = []) {
  const scale = pixelHeight / VIEW;
  const width = pixelWidth / scale;
  if (still) t = 0;
  c.save();
  c.scale(scale, scale);
  const g = c.createLinearGradient(0, 0, 0, VIEW);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, skyColour(height + STAR_Y - (i / 6) * VIEW));
  c.fillStyle = g; c.fillRect(0, 0, width, VIEW);
  c.translate(width / 2, 0);

  // Distant stars, brighter with height.
  for (let i = 0; i < 170; i++) {
    const y = (scatter(i) * VIEW + height * (0.04 + scatter(i + 900) * 0.1)) % VIEW;
    c.globalAlpha = Math.min(1, 0.25 + height / 5000) * (0.55 + 0.45 * Math.sin(t * 1.5 + i));
    circle(c, (scatter(i + 300) - 0.5) * width, y, 0.6 + scatter(i + 600) * 1.5, i % 9 ? '#ffffff' : '#ffdf9a');
  }
  c.globalAlpha = 1;
  aurora(c, width, height, t);

  for (const thing of THINGS) {
    const y = STAR_Y + (height - thing.h) * thing.depth;
    if (y < -thing.reach - 400 || y > VIEW + thing.reach) continue;
    c.save(); c.translate(thing.x * width, y); thing.draw(c, t, width); c.restore();
  }

  const snow = still ? 0 : 1 - within(height, 2000, Infinity, 900);
  if (snow > 0) {
    for (let i = 0; i < 110; i++) {
      const near = 0.4 + scatter(i + 50);
      const y = (scatter(i) * VIEW + t * 48 * near + height * near) % VIEW;
      c.globalAlpha = snow * Math.min(0.9, near * 0.75);
      circle(c, (scatter(i + 70) - 0.5) * width + Math.sin(t + i) * 12, y, near * 2.5, '#ffffff');
    }
    c.globalAlpha = 1;
  }

  friends.forEach((friend, i) => friendStar(c, friend, i, height, width, t));

  // The player's star.
  c.translate(0, STAR_Y - 8);
  const tail = Math.min(230, speed * 0.6);
  if (tail > 4) {
    const fade = c.createLinearGradient(0, 0, 0, tail);
    fade.addColorStop(0, 'rgba(255,214,110,.75)'); fade.addColorStop(1, 'rgba(255,214,110,0)');
    c.fillStyle = fade; c.beginPath(); c.moveTo(-17, 4); c.lineTo(17, 4); c.lineTo(0, tail); c.fill();
  }
  glow(c, 0, 0, 92 + Math.sin(t * 2.2) * 8, '#ffcf5c', 0.62);
  c.rotate(Math.sin(t * 1.4) * 0.07);
  paperStar(c, 32, PAPERS[0]);
  c.restore();
}
