// Draws the placeholder art for the landing page and writes it to public/assets/landing with the final file names.
// Blender renders will replace the .webp sprites later; the file names and sizes stay the same.
// Run: node tools/make-landing-assets.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = fileURLToPath(new URL('../public/assets/landing/', import.meta.url));
mkdirSync(out, { recursive: true });

const C = { ink: '#14070C', night: '#1F0B1E', maroon: '#5B0F1F', crimson: '#8E1B2B', red: '#E0302E', gold: '#E8B04B', goldLight: '#FFD98A', amber: '#FFB347', cream: '#F4EAD5', teal: '#1E6F73' };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
const radial = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
const linear = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;

const files = [];
const vector = (name, w, h, body, defs) => files.push({ name, text: svg(w, h, body, defs) });
const raster = (name, w, h, body, defs, type = 'webp') => files.push({ name, raster: type, text: svg(w, h, body, defs) });

// ---------- shared drawing helpers
function palm(x, y, height, lean, color, fronds = 8) {
  const topX = x + lean, topY = y - height;
  let s = `<path d="M${x - 7},${y} Q${x + lean * 0.2},${y - height * 0.55} ${topX - 3},${topY} L${topX + 3},${topY} Q${x + lean * 0.2 + 12},${y - height * 0.55} ${x + 7},${y} Z" fill="${color}"/>`;
  for (let i = 0; i < fronds; i++) {
    const a = (-170 + (i * 160) / (fronds - 1)) * (Math.PI / 180);
    const len = height * (0.34 + rnd() * 0.1);
    const ex = topX + Math.cos(a) * len, ey = topY + Math.sin(a) * len * 0.7 + len * 0.42;
    const cx = topX + Math.cos(a) * len * 0.55, cy = topY + Math.sin(a) * len * 0.8 - len * 0.12;
    const wide = len * 0.13;
    s += `<path d="M${topX},${topY} Q${cx},${cy - wide} ${ex},${ey} Q${cx + 4},${cy + wide * 1.1} ${topX},${topY + 5} Z" fill="${color}"/>`;
  }
  return s + `<circle cx="${topX - 4}" cy="${topY + 6}" r="5" fill="${color}"/><circle cx="${topX + 5}" cy="${topY + 8}" r="5" fill="${color}"/>`;
}
const star = (cx, cy, r1, r2, n, rot = 0) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
};
const win = (x, y, w, h, glow = C.amber) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${glow}"/><rect x="${x + w / 2 - 0.6}" y="${y}" width="1.2" height="${h}" fill="#3a1410" opacity=".55"/>`;

// ---------- sleigh, santa, reindeer (900x500, faces right)
function reindeer(x, y, s, shade) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${shade}">
    <path d="M-62,-18 Q-60,-38 -30,-38 L34,-36 Q56,-34 58,-18 Q56,2 30,6 L-34,6 Q-62,6 -62,-18Z"/>
    <path d="M46,-30 L74,-62 Q86,-66 84,-52 L72,-24 Q62,-12 48,-12Z"/>
    <ellipse cx="82" cy="-56" rx="15" ry="10" transform="rotate(-18 82 -56)"/>
    <rect x="-52" y="-2" width="9" height="44" rx="4"/><rect x="-34" y="0" width="9" height="40" rx="4" opacity=".8"/>
    <rect x="30" y="-2" width="9" height="44" rx="4"/><rect x="46" y="0" width="9" height="40" rx="4" opacity=".8"/>
    <path d="M78,-64 q-6,-26 8,-40 m-8,24 q10,-8 20,-6 m-12,-20 q8,-6 14,-16" fill="none" stroke="#e8d3a8" stroke-width="4" stroke-linecap="round"/>
    <path d="M72,-62 q-4,-26 -20,-34 m8,18 q-10,-4 -18,2" fill="none" stroke="#c9b083" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="86" cy="-58" r="2.6" fill="#1a0c08"/>
    <path d="M-62,-24 q-14,-2 -12,10" stroke="${shade}" stroke-width="7" fill="none" stroke-linecap="round"/>
    <circle cx="14" cy="-22" r="8" fill="${C.gold}" opacity=".85"/>
  </g>`;
}
raster('santa-sleigh.webp', 900, 500, `
  <ellipse cx="480" cy="470" rx="380" ry="16" fill="#000" opacity=".0"/>
  <path d="M120,300 C230,300 300,300 360,294 M120,342 C230,342 300,336 360,326" stroke="${C.goldLight}" stroke-width="3" fill="none" opacity=".7"/>
  ${reindeer(150, 290, 0.92, '#5a3322')}${reindeer(300, 290, 0.92, '#6a3d29')}${reindeer(440, 288, 0.92, '#7a4a32')}
  <path d="M500,300 L504,310 M500,312 L720,312" stroke="${C.gold}" stroke-width="3"/>
  <g>
    <path d="M520,250 L820,250 Q850,252 856,214 Q858,196 840,196 L850,222 Q840,236 820,236 L540,236 Z" fill="${C.crimson}"/>
    <path d="M530,246 L830,246 Q820,330 760,352 L580,352 Q540,330 530,246Z" fill="${C.red}"/>
    <path d="M530,262 L830,262" stroke="${C.gold}" stroke-width="6"/>
    <path d="M540,350 Q520,392 560,396 L790,396 Q860,392 868,364" stroke="${C.gold}" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M590,352 L586,392 M700,352 L700,392 M770,352 L774,392" stroke="${C.gold}" stroke-width="6"/>
    <path d="M562,286 q20,-16 40,0 q20,-16 40,0 q20,-16 40,0 q20,-16 40,0 q20,-16 40,0" stroke="#3f8f4a" stroke-width="9" fill="none" stroke-linecap="round"/>
    <g transform="translate(838 332)"><path d="M-8,-20 q8,-8 16,0 l6,26 h-28z" fill="${C.amber}"/><circle cx="0" cy="8" r="4" fill="#7a4a10"/></g>
  </g>
  <ellipse cx="650" cy="206" rx="70" ry="50" fill="${C.cream}" opacity=".95" transform="rotate(-8 650 206)"/>
  <path d="M590,170 q60,-36 130,-6 l-8,34 q-60,-22 -118,6z" fill="${C.cream}"/>
  <path d="M586,150 Q640,70 700,120 Q728,140 712,172 Q640,140 586,170Z" fill="${C.red}"/>
  <circle cx="722" cy="124" r="16" fill="${C.cream}"/>
  <path d="M582,164 Q640,132 716,168 L712,184 Q640,160 584,184Z" fill="${C.cream}"/>
  <path d="M598,228 Q654,300 716,236 Q712,282 654,300 Q604,282 598,228Z" fill="#fff"/>
  <circle cx="654" cy="198" r="44" fill="#f0c19a"/>
  <path d="M606,214 Q654,300 702,214 Q690,272 654,284 Q618,272 606,214Z" fill="#fff"/>
  <circle cx="654" cy="210" r="8" fill="#e59a7c"/>
  <circle cx="632" cy="190" r="11" fill="none" stroke="${C.gold}" stroke-width="3.5"/><circle cx="676" cy="190" r="11" fill="none" stroke="${C.gold}" stroke-width="3.5"/>
  <path d="M643,190 h12" stroke="${C.gold}" stroke-width="3"/>
  <circle cx="632" cy="191" r="3" fill="#2a1410"/><circle cx="676" cy="191" r="3" fill="#2a1410"/>
  <path d="M610,262 Q650,250 700,262 L730,330 L580,330Z" fill="${C.red}"/>
  <path d="M590,300 q-40,10 -36,60 q30,20 70,-10z" fill="#7a3b1c"/>
`);

// ---------- sleigh trail
vector('sleigh-trail.svg', 600, 80, [...Array(26)].map((_, i) => {
  const t = i / 25, x = 590 - t * 580, r = 6 - t * 5, y = 40 + Math.sin(t * 9) * 12 * t;
  return `<polygon points="${star(x, y, r * 1.6, r * 0.5, 4)}" fill="${i % 3 ? C.goldLight : '#fff'}" opacity="${(1 - t) * 0.95}"/>`;
}).join(''));

// ---------- moon, paper star
raster('moon.webp', 400, 400, `<circle cx="200" cy="200" r="190" fill="url(#g)"/><circle cx="200" cy="200" r="86" fill="#fff3d6"/><circle cx="172" cy="182" r="14" fill="#e8d3a8" opacity=".6"/><circle cx="226" cy="224" r="20" fill="#e8d3a8" opacity=".5"/><circle cx="212" cy="168" r="8" fill="#e8d3a8" opacity=".5"/>`, radial('g', [[0, '#ffe9b8', 0.55], [0.45, '#ffcf80', 0.16], [1, '#ffcf80', 0]]));
raster('paper-star.webp', 400, 520, `
  <path d="M200,0 V150" stroke="${C.gold}" stroke-width="3"/>
  <circle cx="200" cy="300" r="190" fill="url(#g)"/>
  <polygon points="${star(200, 300, 130, 62, 8, Math.PI / 8)}" fill="${C.red}"/>
  <polygon points="${star(200, 300, 130, 62, 8, Math.PI / 8)}" fill="url(#shade)"/>
  <polygon points="${star(200, 300, 92, 44, 8, 0)}" fill="#ff6a4a"/>
  <polygon points="${star(200, 300, 58, 28, 8, Math.PI / 8)}" fill="${C.goldLight}"/>
  <circle cx="200" cy="300" r="16" fill="#fff6dc"/>
  <path d="M170,430 q30,60 60,0" fill="none" stroke="${C.red}" stroke-width="8" stroke-linecap="round"/>
  <path d="M184,436 l-8,40 M200,440 l0,54 M216,436 l8,40" stroke="${C.red}" stroke-width="5" stroke-linecap="round"/>
`, radial('g', [[0, '#ff7a4a', 0.65], [0.5, '#e0302e', 0.2], [1, '#e0302e', 0]]) + linear('shade', [[0, '#000', 0], [1, '#000', 0.35]], 1, 1));

// ---------- clouds
const clouds = (n, shade, alpha) => [...Array(n)].map(() => {
  const x = rnd() * 1500 + 40, y = rnd() * 200 + 80, w = 120 + rnd() * 200;
  return `<g opacity="${alpha}" fill="${shade}"><ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.17}"/><ellipse cx="${x - w * 0.4}" cy="${y - 14}" rx="${w * 0.45}" ry="${w * 0.14}"/><ellipse cx="${x + w * 0.3}" cy="${y - 20}" rx="${w * 0.5}" ry="${w * 0.15}"/></g>`;
}).join('');
raster('clouds-1.webp', 1600, 400, clouds(7, '#6b2a4c', 0.42));
raster('clouds-2.webp', 1600, 400, clouds(6, '#8a3a52', 0.34));

// ---------- far hills and church
vector('hills-far.svg', 1600, 500, `
  <path d="M0,500 V300 Q200,220 420,290 T820,270 T1220,300 T1600,250 V500Z" fill="#35122a"/>
  <path d="M0,500 V360 Q300,300 560,350 T1080,340 T1600,330 V500Z" fill="#2a0f22"/>
  <path d="M0,330 Q300,290 560,330 T1080,320 T1600,310" stroke="#c0405a" stroke-width="3" fill="none" opacity=".25"/>`);
vector('church.svg', 420, 460, `
  <defs><radialGradient id="w"><stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#ffb347"/></radialGradient></defs>
  <path d="M0,460 V300 L110,300 L110,160 L150,160 L150,300 L420,300 V460Z" fill="#26101e"/>
  <path d="M110,160 L130,70 L150,160Z" fill="#26101e"/>
  <path d="M60,300 L60,250 L210,200 L360,250 L360,300Z" fill="#2f1224"/>
  <path d="M130,70 V30 M118,44 H142" stroke="${C.goldLight}" stroke-width="5"/>
  <path d="M122,194 q8,-14 16,0 v26 h-16z" fill="url(#w)"/>
  <path d="M96,340 q14,-26 28,0 v50 h-28z M180,340 q14,-26 28,0 v50 h-28z M264,340 q14,-26 28,0 v50 h-28z" fill="url(#w)"/>
  <path d="M190,420 V372 q20,-26 40,0 V420Z" fill="#1a0a14"/>
  <circle cx="210" cy="255" r="14" fill="url(#w)"/>
  <circle cx="130" cy="50" r="46" fill="${C.amber}" opacity=".12"/>`);

// ---------- mid palms and houses
vector('palms-mid.svg', 1600, 520, [[120, 0.9, 20], [310, 0.7, -16], [520, 1, 26], [860, 0.8, -22], [1080, 1, 18], [1330, 0.75, -14], [1520, 0.95, 22]]
  .map(([x, s, l]) => palm(x, 520, 330 * s, l, '#240c1d', 9)).join(''));
vector('houses.svg', 1600, 280, [60, 300, 560, 880, 1160, 1400].map((x, i) => {
  const w = 130 + (i % 3) * 20;
  return `<g transform="translate(${x} 0)"><rect y="150" width="${w}" height="130" fill="#2c1223"/><path d="M-12,152 L${w / 2},84 L${w + 12},152Z" fill="#3a1628"/>${win(18, 178, 24, 30)}${win(w - 44, 178, 24, 30, i % 2 ? C.goldLight : C.amber)}<rect x="${w / 2 - 10}" y="214" width="20" height="66" fill="#170810"/><circle cx="${w / 2}" cy="120" r="5" fill="${C.red}"/></g>`;
}).join(''));

// ---------- backwater and boat
vector('backwater.svg', 1600, 420, `
  <rect width="1600" height="420" fill="url(#w)"/>
  ${[...Array(40)].map(() => `<rect x="${rnd() * 1500}" y="${12 + rnd() * 380}" width="${30 + rnd() * 160}" height="2.5" rx="1.2" fill="${rnd() > 0.5 ? C.amber : C.goldLight}" opacity="${0.12 + rnd() * 0.25}"/>`).join('')}
  <path d="M0,0 H1600" stroke="#c0405a" stroke-width="3" opacity=".25"/>`, linear('w', [[0, '#1a2a36'], [0.4, '#10333a'], [1, '#0b1c24']]));
vector('boat.svg', 520, 210, `
  <path d="M10,120 Q130,190 260,190 Q420,190 510,100 Q420,140 260,140 Q110,140 10,120Z" fill="#2b130e"/>
  <path d="M100,126 Q170,40 270,40 Q370,40 430,112 Z" fill="#6a4a22"/>
  <path d="M130,118 Q190,64 270,64 Q350,64 400,114Z" fill="#3a2410"/>
  <path d="M120,118 Q180,52 270,52" stroke="#a07a3c" stroke-width="3" fill="none" opacity=".6"/>
  <circle cx="470" cy="84" r="34" fill="${C.amber}" opacity=".2"/><rect x="464" y="72" width="12" height="18" rx="3" fill="${C.goldLight}"/><path d="M470,70 V50 H440" stroke="#2b130e" stroke-width="3" fill="none"/>
  <path d="M40,170 L-10,200" stroke="#2b130e" stroke-width="5"/>`);

// ---------- near palms
vector('palms-near.svg', 1600, 900, `${palm(70, 940, 800, 70, '#0e0409', 11)}${palm(240, 960, 520, 50, '#12050c', 9)}${palm(1530, 940, 840, -80, '#0e0409', 11)}${palm(1360, 960, 480, -40, '#12050c', 9)}`);

// ---------- house exterior (window centre at 50% / 51%)
raster('house-exterior.webp', 560, 620, `
  <rect width="560" height="620" fill="none"/>
  <ellipse cx="280" cy="585" rx="270" ry="24" fill="#000" opacity=".35"/>
  <path d="M10,230 L280,70 L550,230 L520,236 L280,100 L40,236Z" fill="#3a1218"/>
  <path d="M40,236 L280,92 L520,236 L520,262 L40,262Z" fill="#7a2a22"/>
  ${[...Array(10)].map((_, i) => `<path d="M${40 + i * 48},236 L${280 - (280 - 40 - i * 48) * 0.0},262" stroke="#4a1812" stroke-width="2" opacity=".5"/>`).join('')}
  <path d="M60,262 L60,570 L500,570 L500,262Z" fill="#e9dcc0"/>
  <path d="M60,262 H500 V300 H60Z" fill="#d1bf9a"/>
  <rect x="60" y="540" width="440" height="30" fill="#6b4a2b"/>
  ${[80, 190, 340, 450].map((x) => `<rect x="${x}" y="300" width="14" height="242" fill="#5a3a22"/>`).join('')}
  <rect x="150" y="328" width="260" height="176" rx="6" fill="#4a2c18"/>
  <rect x="162" y="340" width="236" height="152" rx="3" fill="url(#glow)"/>
  <path d="M280,340 V492 M162,416 H398" stroke="#4a2c18" stroke-width="6"/>
  <g opacity=".85"><circle cx="228" cy="400" r="20" fill="#fff3c8" opacity=".55"/></g>
  <rect x="236" y="506" width="88" height="34" fill="#4a2c18"/>
  <path d="M60,300 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0 q22,18 44,0" stroke="${C.red}" stroke-width="3" fill="none" opacity=".0"/>
  <path d="M70,304 q24,20 48,0 q24,20 48,0 q24,20 48,0 q24,20 48,0 q24,20 48,0 q24,20 48,0 q24,20 48,0 q24,20 48,0" stroke="${C.goldLight}" stroke-width="2.5" fill="none" opacity=".8"/>
  ${[100, 170, 240, 310, 380, 450].map((x, i) => `<circle cx="${x}" cy="${322 + (i % 2) * 6}" r="4.5" fill="${i % 3 === 0 ? C.red : i % 3 === 1 ? C.goldLight : '#6fa8ff'}"/>`).join('')}
  <polygon points="${star(280, 178, 30, 14, 8, Math.PI / 8)}" fill="${C.red}"/><circle cx="280" cy="178" r="48" fill="${C.red}" opacity=".18"/>
`, radial('glow', [[0, '#fff3c8'], [0.5, '#ffd98a'], [1, '#ffb347']]));
vector('window-glow.svg', 800, 800, `<circle cx="400" cy="400" r="400" fill="url(#g)"/>`, radial('g', [[0, '#fff3c8', 1], [0.25, '#ffd98a', 0.85], [0.6, '#ffb347', 0.35], [1, '#ffb347', 0]]));

// ---------- interior
raster('interior-bg.webp', 1920, 1080, `
  <rect width="1920" height="1080" fill="url(#wall)"/>
  ${[...Array(30)].map((_, i) => `<rect x="${i * 64}" y="0" width="3" height="800" fill="#1a0a06" opacity=".5"/>`).join('')}
  <rect y="800" width="1920" height="280" fill="url(#floor)"/>
  ${[...Array(10)].map((_, i) => `<path d="M0,${810 + i * 30} H1920" stroke="#150805" stroke-width="2" opacity=".5"/>`).join('')}
  <rect x="150" y="180" width="360" height="400" fill="#150a14"/><rect x="162" y="192" width="336" height="376" fill="#0d1230"/>
  <polygon points="${star(330, 280, 5, 2, 4)}" fill="#fff" opacity=".9"/><polygon points="${star(420, 360, 4, 2, 4)}" fill="#fff" opacity=".7"/><polygon points="${star(250, 420, 3, 1.5, 4)}" fill="#fff" opacity=".7"/>
  <path d="M330,192 V568 M162,380 H498" stroke="#3a2010" stroke-width="10"/>
  <path d="M120,176 H540" stroke="#5a3a1c" stroke-width="14"/>
  <path d="M120,150 q60,60 140,0 t140,0 t140,0" stroke="#3f8f4a" stroke-width="10" fill="none"/>
  ${[150, 280, 410, 530].map((x, i) => `<circle cx="${x}" cy="${178 + (i % 2) * 18}" r="7" fill="${i % 2 ? C.goldLight : C.red}"/>`).join('')}
  <rect x="1480" y="140" width="260" height="360" rx="6" fill="#2b130d"/><rect x="1496" y="156" width="228" height="328" fill="#3a1d12"/>
  <circle cx="1610" cy="320" r="70" fill="${C.cream}" opacity=".35"/>
  <rect width="1920" height="1080" fill="url(#vig)"/>
`, linear('wall', [[0, '#2a130d'], [1, '#3a1c12']]) + linear('floor', [[0, '#2a1209'], [1, '#12080a']]) + radial('vig', [[0.35, '#000', 0], [1, '#000', 0.7]]));
raster('tree.webp', 500, 800, `
  <ellipse cx="250" cy="770" rx="150" ry="20" fill="#000" opacity=".4"/>
  <rect x="226" y="690" width="48" height="80" fill="#5a3a22"/>
  <path d="M250,60 L420,280 H330 L450,500 H350 L480,700 H20 L150,500 H50 L170,280 H80Z" fill="#1f6a3a"/>
  <path d="M250,60 L330,280 L410,500 L470,700 H250Z" fill="#17522c" opacity=".6"/>
  ${[...Array(22)].map((_, i) => { const y = 160 + rnd() * 500, half = 30 + (y - 60) * 0.3; return `<circle cx="${250 + (rnd() * 2 - 1) * half}" cy="${y}" r="7" fill="${[C.red, C.goldLight, '#6fa8ff', '#fff'][i % 4]}"/>`; }).join('')}
  <path d="M110,610 q140,-70 280,0 M130,420 q120,-50 240,0 M170,250 q80,-30 160,0" stroke="${C.goldLight}" stroke-width="3" fill="none" opacity=".85"/>
  <polygon points="${star(250, 56, 34, 15, 5, -Math.PI / 2)}" fill="${C.gold}"/><circle cx="250" cy="60" r="52" fill="${C.amber}" opacity=".25"/>
  <rect x="150" y="730" width="90" height="56" fill="${C.red}"/><rect x="190" y="730" width="10" height="56" fill="${C.gold}"/><rect x="270" y="742" width="80" height="44" fill="#2a5aa8"/><rect x="306" y="742" width="9" height="44" fill="${C.goldLight}"/>
`);
raster('rocking-chair-appachan.webp', 600, 700, `
  <ellipse cx="300" cy="660" rx="230" ry="20" fill="#000" opacity=".4"/>
  <path d="M110,600 Q300,690 500,600" stroke="#4a2c18" stroke-width="16" fill="none" stroke-linecap="round"/>
  <path d="M160,320 L130,600 M440,320 L470,600 M170,430 H430" stroke="#4a2c18" stroke-width="18" stroke-linecap="round"/>
  <path d="M150,170 L130,430 H470 L450,170Z" fill="#6a3d22"/><path d="M190,200 H410 V420 H190Z" fill="#b88a4a" opacity=".5"/>
  <path d="M180,430 H430 Q470,440 470,470 H160 Q150,440 180,430Z" fill="#7a4a28"/>
  <ellipse cx="300" cy="330" rx="104" ry="150" fill="${C.cream}"/>
  <path d="M200,350 Q300,470 410,350 L440,500 Q300,540 160,500Z" fill="#8e2a3a"/>
  <path d="M200,400 H440 M190,440 H445 M185,480 H440" stroke="#c0405a" stroke-width="4" opacity=".7"/>
  <circle cx="300" cy="226" r="62" fill="#c98f66"/>
  <path d="M240,206 Q300,150 360,206 Q330,180 300,180 Q270,180 240,206Z" fill="#eee"/>
  <path d="M242,236 Q300,330 358,236 Q340,284 300,296 Q260,284 242,236Z" fill="#eee"/>
  <path d="M268,232 q12,8 24,0 M308,232 q12,8 24,0" stroke="#3a2010" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M284,258 q16,8 32,0" stroke="#7a3a2a" stroke-width="4" fill="none" stroke-linecap="round"/>
  <text x="400" y="150" font-family="Georgia,serif" font-size="46" fill="${C.goldLight}" opacity=".9">z</text><text x="436" y="108" font-family="Georgia,serif" font-size="34" fill="${C.goldLight}" opacity=".7">z</text><text x="462" y="76" font-family="Georgia,serif" font-size="24" fill="${C.goldLight}" opacity=".5">z</text>
`);
raster('plum-cake-dome.webp', 500, 500, `
  <ellipse cx="250" cy="440" rx="200" ry="22" fill="#000" opacity=".35"/>
  <ellipse cx="250" cy="420" rx="190" ry="26" fill="${C.gold}"/><ellipse cx="250" cy="412" rx="186" ry="22" fill="#f4d388"/>
  <path d="M120,408 Q120,330 250,326 Q380,330 380,408 Z" fill="#3a160e"/>
  <path d="M130,360 Q250,336 370,360" stroke="${C.cream}" stroke-width="12" fill="none" stroke-linecap="round" opacity=".85"/>
  ${[160, 210, 260, 310, 350].map((x, i) => `<circle cx="${x}" cy="${372 + (i % 2) * 12}" r="6" fill="${i % 2 ? C.red : C.goldLight}"/>`).join('')}
  <path d="M70,410 Q70,90 250,80 Q430,90 430,410 Z" fill="url(#dome)" stroke="#fff" stroke-opacity=".45" stroke-width="3"/>
  <path d="M110,360 Q112,170 200,118" stroke="#fff" stroke-opacity=".55" stroke-width="9" fill="none" stroke-linecap="round"/>
  <circle cx="250" cy="68" r="14" fill="${C.gold}"/>
  <circle cx="250" cy="330" r="150" fill="${C.amber}" opacity=".13"/>
`, radial('dome', [[0, '#fff3d6', 0.12], [1, '#ffd98a', 0.22]]));

// ---------- presents
const present = (name, body, ribbon, w = 400, h = 400, lid = '') => raster(name, w, h, `
  <ellipse cx="${w / 2}" cy="${h - 22}" rx="${w * 0.4}" ry="16" fill="#000" opacity=".35"/>
  <rect x="${w * 0.12}" y="${h * 0.34}" width="${w * 0.76}" height="${h * 0.58}" rx="8" fill="${body}"/>
  <rect x="${w * 0.12}" y="${h * 0.34}" width="${w * 0.76}" height="${h * 0.1}" fill="#000" opacity=".12"/>
  <rect x="${w * 0.46}" y="${h * 0.34}" width="${w * 0.08}" height="${h * 0.58}" fill="${ribbon}"/>
  <rect x="${w * 0.08}" y="${h * 0.22}" width="${w * 0.84}" height="${h * 0.16}" rx="8" fill="${body}"/>
  <rect x="${w * 0.08}" y="${h * 0.22}" width="${w * 0.84}" height="${h * 0.06}" rx="6" fill="#fff" opacity=".18"/>
  <rect x="${w * 0.46}" y="${h * 0.22}" width="${w * 0.08}" height="${h * 0.16}" fill="${ribbon}"/>
  <path d="M${w / 2},${h * 0.22} q-${w * 0.2},-${h * 0.2} -${w * 0.2},-${h * 0.05} q0,${h * 0.1} ${w * 0.2},${h * 0.05} q${w * 0.2},${h * 0.05} ${w * 0.2},-${h * 0.05} q0,-${h * 0.15} -${w * 0.2},${h * 0.05}z" fill="${ribbon}"/>
  <circle cx="${w / 2}" cy="${h * 0.21}" r="${w * 0.04}" fill="${ribbon}" stroke="#000" stroke-opacity=".2"/>${lid}`);
present('present-closed-red.webp', '#b4232a', C.gold);
present('present-closed-green.webp', '#1f6a3a', '#f4d388');
present('present-closed-gold.webp', '#d9a43c', C.crimson);
present('present-closed-blue.webp', '#2a4fa0', '#f4ead5');
raster('present-open.webp', 400, 460, `
  <ellipse cx="200" cy="440" rx="160" ry="16" fill="#000" opacity=".35"/>
  <circle cx="200" cy="250" r="190" fill="url(#g)"/>
  <rect x="48" y="224" width="304" height="200" rx="8" fill="#9a1d24"/>
  <rect x="180" y="224" width="40" height="200" fill="${C.gold}"/>
  <path d="M60,224 L90,190 H310 L340,224Z" fill="#3a1208"/>
  <path d="M96,206 Q200,160 304,206 L300,224 H100Z" fill="#4a1a0e"/>
  <path d="M120,198 q16,-14 32,0 M200,190 q16,-14 32,0 M260,200 q16,-14 32,0" stroke="${C.cream}" stroke-width="7" fill="none" stroke-linecap="round" opacity=".9"/>
  <g transform="rotate(-24 330 120)"><rect x="236" y="76" width="190" height="40" rx="8" fill="#b4232a"/><rect x="316" y="76" width="30" height="40" fill="${C.gold}"/></g>
  <circle cx="150" cy="120" r="3" fill="${C.goldLight}"/><circle cx="262" cy="96" r="2.4" fill="#fff"/><circle cx="196" cy="70" r="3.4" fill="${C.goldLight}"/>
`, radial('g', [[0, '#ffd98a', 0.5], [0.6, '#ffb347', 0.12], [1, '#ffb347', 0]]));

vector('ribbon.svg', 600, 120, `<path d="M0,40 H600 V80 H0Z" fill="${C.gold}"/><path d="M0,40 H600 V52 H0Z" fill="#fff" opacity=".25"/><path d="M300,60 q-90,-70 -110,-20 q10,40 110,20 q100,20 110,-20 q-20,-50 -110,20z" fill="${C.goldLight}"/><circle cx="300" cy="60" r="16" fill="${C.gold}"/>`);

// ---------- favicon and social card
vector('favicon.svg', 64, 64, `<rect width="64" height="64" rx="14" fill="${C.ink}"/><polygon points="${star(32, 33, 24, 10, 5, -Math.PI / 2)}" fill="${C.gold}"/>`);
raster('og-image.png', 1200, 630, `
  <rect width="1200" height="630" fill="url(#bg)"/>
  ${[...Array(60)].map(() => `<circle cx="${rnd() * 1200}" cy="${rnd() * 330}" r="${rnd() * 1.8 + 0.4}" fill="#fff" opacity="${0.3 + rnd() * 0.6}"/>`).join('')}
  <circle cx="930" cy="250" r="260" fill="url(#g)"/>
  <polygon points="${star(930, 250, 120, 50, 8, Math.PI / 8)}" fill="${C.red}"/><polygon points="${star(930, 250, 60, 26, 8, 0)}" fill="${C.goldLight}"/>
  <path d="M0,560 Q300,500 600,540 T1200,520 V630 H0Z" fill="#240c1d"/>
  <text x="70" y="270" font-family="Georgia, 'Times New Roman', serif" font-size="68" font-weight="700" fill="${C.goldLight}">Christmas and New Year</text>
  <text x="70" y="352" font-family="Georgia, 'Times New Roman', serif" font-size="68" font-weight="700" fill="${C.goldLight}">games for your family</text>
  <text x="70" y="430" font-family="Arial, sans-serif" font-size="32" fill="${C.cream}" opacity=".85">Free in your browser. Everyone joins from their own phone.</text>
`, linear('bg', [[0, '#0b0e1a'], [0.6, '#3a0f22'], [1, '#5B0F1F']]) + radial('g', [[0, '#ff7a4a', 0.5], [1, '#e0302e', 0]]), 'png');

// ---------- write everything
// Browsers keep an SVG's own aspect ratio even under object-fit, so the stretched silhouettes say so themselves.
const FIT = { 'hills-far.svg': 'none', 'houses.svg': 'none', 'palms-mid.svg': 'none', 'backwater.svg': 'none', 'palms-near.svg': 'xMidYMid slice' };
for (const f of files) {
  if (FIT[f.name]) f.text = f.text.replace('<svg ', `<svg preserveAspectRatio="${FIT[f.name]}" `);
  if (!f.raster) { writeFileSync(out + f.name, f.text); continue; }
  const img = sharp(Buffer.from(f.text), { density: 96 });
  await (f.raster === 'png' ? img.png({ compressionLevel: 9 }) : img.webp({ quality: 80, alphaQuality: 90 })).toFile(out + f.name);
}
console.log(`wrote ${files.length} files to ${out}`);
