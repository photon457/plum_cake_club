// The landing page's motion: snow, the scroll-driven tiptoe past Appachan, and ornaments that swing. No library.
import { gameOf, readCode, type GameId } from '../../../shared/codes';
import { goToRoom } from '../join';
import { startCountdown } from './newyear';

const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const still = matchMedia('(prefers-reduced-motion: reduce)');
still.addEventListener('change', () => location.reload());

const hero = $('.hero');
const away = $('.away');
const night = $('.night');
const stage = $('.stage');
const room = $('.room');
const cousin = $('.cousin');

// ---------------------------------------------------------------- the room
/** How much scrolling, in screens, he sleeps through before waking. It drains away while you are gentle. */
const WAKES_AT = 1.15;
const AWAKE_FOR = 1500;

let walked = 0; // how far the cousin has got, 0 to 1
let facing = 1;
let noise = 0;
let awakeUntil = 0;

const progress = () => {
  const r = night.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

function placeCousin() {
  const roomW = room.offsetWidth, w = cousin.offsetWidth;
  room.style.transform = `translateX(${-(roomW - innerWidth) * walked}px)`;
  const x = -w * 0.95 + (roomW + w * 0.8) * walked;
  cousin.style.transform = `translateX(${x}px) scaleX(${facing})`;
  cousin.classList.toggle('step', Math.floor(x / (w * 0.16)) % 2 !== 0);
}

// ---------------------------------------------------------------- ornaments: damped pendulums pushed by the scroll
const bells = [...document.querySelectorAll<HTMLElement>('.hang')].map((node, i) => ({ node, angle: 0, speed: 0, stiff: 22 + i * 5, shown: '' }));

// ---------------------------------------------------------------- snow
const canvas = $<HTMLCanvasElement>('.snow');
const ctx = canvas.getContext('2d')!;
let flakes: { x: number; y: number; r: number; v: number; sway: number }[] = [];
let wide = 0, tall = 0;

function sizeSnow() {
  const dpr = Math.min(devicePixelRatio, 2);
  wide = hero.clientWidth; tall = hero.clientHeight;
  canvas.width = wide * dpr; canvas.height = tall * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  flakes = Array.from({ length: Math.round(clamp(wide / 11, 45, 130)) }, () => {
    const near = Math.random() ** 2.4;
    return { x: Math.random() * wide, y: Math.random() * tall, r: 0.8 + near * 2.8, v: 16 + near * 42, sway: Math.random() * 6.28 };
  });
}

function drawSnow(dt: number, now: number) {
  ctx.clearRect(0, 0, wide, tall);
  ctx.fillStyle = '#fff3e2';
  for (const f of flakes) {
    f.y += f.v * dt;
    f.x += Math.sin(now / 1700 + f.sway) * f.r * 5 * dt;
    if (f.y > tall + 5) { f.y = -5; f.x = Math.random() * wide; }
    ctx.globalAlpha = 0.28 + f.r * 0.15;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
  }
}

// ---------------------------------------------------------------- one loop for everything
let lastY = scrollY, lastT = performance.now();
function frame(now: number) {
  const dt = Math.min((now - lastT) / 1000, 0.05);
  const moved = scrollY - lastY;
  lastT = now; lastY = scrollY;

  if (scrollY < tall) {
    drawSnow(dt, now);
    away.style.setProperty('--off', clamp(scrollY / tall * 1.3).toFixed(4));
  }

  const r = night.getBoundingClientRect();
  if (r.top < innerHeight && r.bottom > 0) {
    const pinned = r.top <= 0 && r.bottom >= innerHeight;
    noise = (noise + (pinned ? Math.abs(moved) / innerHeight : 0)) * Math.exp(-1.7 * dt);
    if (noise > WAKES_AT && now > awakeUntil) { awakeUntil = now + AWAKE_FOR; noise = 0; }
    const awake = now < awakeUntil;
    stage.classList.toggle('loud', awake);
    // While he is looking, the cousin stands dead still, then hurries to catch up.
    if (!awake) {
      const gap = progress() - walked;
      if (Math.abs(gap) > 0.0005) { facing = gap > 0 ? 1 : -1; walked += gap * (1 - Math.exp(-7 * dt)); }
    }
    placeCousin();
  }

  for (const b of bells) {
    b.speed += (-b.angle * b.stiff - b.speed * 1.5) * dt + clamp(moved, -60, 60) * 0.11;
    b.angle = clamp(b.angle + b.speed * dt, -11, 11);
    const s = b.angle.toFixed(2);
    if (s !== b.shown) { b.shown = s; b.node.style.setProperty('--swing', `${s}deg`); }
  }
  requestAnimationFrame(frame);
}

for (const b of bells) b.node.addEventListener('pointerenter', (e) => { if (!still.matches) b.speed += e.movementX >= 0 ? -22 : 22; });

const resized = () => {
  sizeSnow();
  if (still.matches) { walked = 0.5; placeCousin(); drawSnow(0, 0); }
};
new ResizeObserver(resized).observe(hero);
if (!still.matches) { walked = progress(); requestAnimationFrame(frame); }

// ---------------------------------------------------------------- join by code
const form = $<HTMLFormElement>('.join');
const code = $<HTMLInputElement>('#code');
const who = $<HTMLInputElement>('#join-name');
const help = $('#code-help');
const helpText = help.textContent!;
const say = (text: string, wrong?: HTMLInputElement) => {
  help.className = wrong ? 'bad' : '';
  help.textContent = text;
  for (const box of [who, code]) box.removeAttribute('aria-invalid');
  wrong?.setAttribute('aria-invalid', 'true');
  wrong?.focus();
};
const hints: Record<GameId, string> = {
  appachan: matchMedia('(pointer: coarse)').matches ? 'This is a room in Don’t Wake Appachan, which needs a laptop. Open the code there.' : 'This is a room in Don’t Wake Appachan. Headphones help.',
  roulette: 'This is a room in Resolution Roulette. Your phone is the best place to play.',
  chrillion: 'This is a room in Chrillion. Play on your phone or your laptop.',
  grinch: 'This is a room in Find the Grinch. Keep your screen to yourself.',
};
// The first two letters say which game it is, so say so while they are still typing.
const hint = () => { const game = gameOf(code.value); say(game ? hints[game] : helpText); };
code.addEventListener('input', hint);
who.addEventListener('input', hint);
try { who.value = localStorage.getItem('player-name') ?? ''; } catch { /* private window */ }
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = who.value.trim(), room = readCode(code.value);
  if (!name) return say('Type your name, so the others know who has arrived.', who);
  if (!room) {
    return say(gameOf(code.value) || code.value.trim().length < 6 ? 'A room code has six letters, and never I or O. Check the message you were sent.'
      : 'No game here starts with those two letters. Check the message you were sent.', code);
  }
  try { localStorage.setItem('player-name', name); } catch { /* private window */ }
  goToRoom(room.game, room.code, name);
});

// ---------------------------------------------------------------- the biscuit tin: slips drop in when you reach it
new IntersectionObserver(([e], watch) => {
  if (!e.isIntersecting) return;
  watch.disconnect();
  [[-17, 78, 4], [15, 101, 3], [1, 66, 0], [-6, 110, -2], [9, 86, 2]].forEach(([x, turn, sink], i) => setTimeout(() => {
    const slip = Object.assign(new Image(360, 232), { src: '/assets/landing/slip.webp', alt: '' });
    slip.style.cssText = `--x: ${x}%; --turn: ${turn}deg; --sink: ${sink}%`;
    $('.resolve .slips').append(slip);
  }, still.matches ? 0 : i * 260));
}, { threshold: 0.6 }).observe($('.resolve .tin'));

startCountdown(still.matches);

// The middle snowman keeps his head on until you are looking at him.
const lineup = document.querySelector<HTMLElement>('.lineup')!;
if (!still.matches) {
  lineup.classList.add('on');
  new IntersectionObserver(([e], watch) => {
    if (!e.isIntersecting) return;
    lineup.classList.remove('on');
    watch.disconnect();
  }, { threshold: 0.7 }).observe(lineup);
}
