// Counts down to midnight in India, whatever clock the visitor lives by.
// The numbers show days, hours and minutes; the burning fuse is the seconds hand. When it runs out, the rocket goes up.
const $ = <T extends Element>(q: string) => document.querySelector(q) as T;

const MINUTE = 60_000, HOUR = 60 * MINUTE;
/** India is five and a half hours ahead of UTC all year. */
const IST = 5.5 * HOUR;

export interface Remaining { year: number; arrived: boolean; ms: number }

/** Time left until the next 1 January in India. All of 1 January counts as arrived. */
export function untilNewYear(now: number): Remaining {
  const india = new Date(now + IST);
  const year = india.getUTCFullYear();
  if (india.getUTCMonth() === 0 && india.getUTCDate() === 1) return { year, arrived: true, ms: 0 };
  return { year: year + 1, arrived: false, ms: Date.UTC(year + 1, 0, 1) - IST - now };
}

/** Whole units left. Rounded up to the minute that is burning, so it reads 1 minute until the last fuse is gone. */
export function units(ms: number) {
  const m = Math.ceil(ms / MINUTE);
  return { days: Math.floor(m / 1440), hours: Math.floor(m / 60) % 24, minutes: m % 60 };
}

interface Spark { x: number; y: number; vx: number; vy: number; r: number; life: number; fade: number; color: string }
const COLORS = ['#ffe3a8', '#e0ae55', '#f9ead6', '#ff5a45', '#5fae7d'];

export function startCountdown(still: boolean) {
  const section = $<HTMLElement>('.newyear');
  const count = $<HTMLElement>('.count');
  const title = $<HTMLElement>('#newyear-title');
  const note = $<HTMLElement>('.newyear-note');
  const spoken = $<HTMLElement>('#newyear-left');
  const rocket = $<HTMLImageElement>('.rocket');
  const launch = $<HTMLElement>('.launch');
  const left = $<SVGPathElement>('.fuse-left');
  const canvas = $<HTMLCanvasElement>('.sparks');
  const ctx = canvas.getContext('2d')!;

  // In development, ?now=2026-12-31T23:59:50 pretends it is that time in India.
  const pretend = import.meta.env.DEV ? new URLSearchParams(location.search).get('now') : null;
  const shift = pretend ? Date.parse(`${pretend}+05:30`) - Date.now() : 0;
  const clock = () => Date.now() + shift;

  // ---------------------------------------------------------------- numbers
  let shown = '';
  function show(groups: [string, string][]) {
    const key = groups.join('|');
    if (key === shown) return;
    const old = [...count.querySelectorAll<HTMLElement>('.digit')].map((d) => d.dataset.n);
    const same = old.length === groups.reduce((n, [digits]) => n + digits.length, 0);
    let i = 0;
    count.replaceChildren(...groups.map(([digits, unit]) => {
      const group = document.createElement('div');
      const row = Object.assign(document.createElement('div'), { className: 'count-digits' });
      for (const n of digits) {
        const d = Object.assign(document.createElement('div'), { className: 'digit' });
        d.dataset.n = n;
        d.style.setProperty('--n', n);
        if (!still && shown && (!same || old[i] !== n)) {
          d.animate([{ transform: 'translateY(-16%) scale(.94, 1.06)', opacity: 0 }, { transform: 'translateY(3%) scale(1.05, .95)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
        }
        row.append(d);
        i++;
      }
      group.append(row);
      if (unit) group.append(Object.assign(document.createElement('div'), { className: 'count-unit', textContent: unit }));
      return group;
    }));
    // A year starts with three-digit days: the numbers shrink a little so the row still fits.
    count.style.setProperty('--len', String(Math.max(6, groups.reduce((n, [digits]) => n + digits.length, 0))));
    shown = key;
  }

  let arrived = false;
  function tell(now: number) {
    const t = untilNewYear(now);
    arrived = t.arrived;
    section.classList.toggle('arrived', arrived);
    if (arrived) {
      title.textContent = 'Happy New Year';
      note.textContent = 'It has reached India. Go and wake everyone up.';
      spoken.textContent = `It is ${t.year} in India.`;
      show([[String(t.year), '']]);
      return t;
    }
    const { days, hours, minutes } = units(t.ms);
    const s = (n: number, word: string) => `${word}${n === 1 ? '' : 's'}`;
    title.textContent = `${t.year} is on a short fuse`;
    note.textContent = 'Midnight on 31 December, Indian time.';
    const two = (n: number) => String(n).padStart(2, '0');
    show([[two(days), s(days, 'day')], [two(hours), s(hours, 'hour')], [two(minutes), s(minutes, 'minute')]]);
    const words = `${days} ${s(days, 'day')}, ${hours} ${s(hours, 'hour')} and ${minutes} ${s(minutes, 'minute')} until ${t.year} in India`;
    if (spoken.textContent !== words) spoken.textContent = words;
    return t;
  }

  // ---------------------------------------------------------------- fuse
  let wide = 0, tall = 0, length = 0;
  function layout() {
    wide = section.clientWidth; tall = section.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = wide * dpr; canvas.height = tall * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Along the floor in lazy waves, then up the bottle's shoulder and into its neck.
    const box = { x: launch.offsetLeft, y: launch.offsetTop, w: launch.offsetWidth, h: launch.offsetHeight };
    const mouth = { x: box.x + box.w * 0.5, y: box.y + box.h * 0.552 };
    const floor = box.y + box.h * 0.93;
    const end = box.x + box.w * 0.12;
    const waves = Math.max(2, Math.round(end / 260)) * 2;
    const step = (end + 20) / waves;
    let d = `M-20 ${floor}`;
    for (let i = 0; i < waves; i++) d += ` q${step / 2} ${(i % 2 ? 1 : -1) * 26} ${step} 0`;
    d += ` C${end + box.w * 0.2} ${floor - 24} ${box.x - box.w * 0.02} ${mouth.y - box.h * 0.07} ${mouth.x - box.w * 0.09} ${mouth.y - box.h * 0.035} S${mouth.x} ${mouth.y} ${mouth.x} ${mouth.y + 14}`;
    for (const p of section.querySelectorAll('.fuse path')) p.setAttribute('d', d);
    length = left.getTotalLength();
    left.style.strokeDasharray = `${length} ${length}`;
  }
  /** 0 is freshly lit, 1 is gone. */
  function burn(part: number) {
    left.style.strokeDashoffset = String(-length * part);
    return left.getPointAtLength(length * part);
  }

  // ---------------------------------------------------------------- sparks
  let sparks: Spark[] = [];
  const pick = () => COLORS[Math.floor(Math.random() * COLORS.length)];
  function burst(x: number, y: number, size = 1) {
    const color = pick(), other = pick();
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.283, v = (90 + Math.random() ** 0.5 * 250) * size;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, r: 1.6 + Math.random() * 3.4, life: 1, fade: 0.4 + Math.random() * 0.35, color: i % 3 ? color : other });
    }
  }
  function drawSparks(dt: number) {
    ctx.clearRect(0, 0, wide, tall);
    for (const s of sparks) {
      s.life -= s.fade * dt;
      const drag = Math.exp(-1.5 * dt);
      s.vx *= drag; s.vy = s.vy * drag + 85 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) continue;
      ctx.globalAlpha = Math.min(1, s.life * 1.8);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.4 + 0.6 * s.life), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    sparks = sparks.filter((s) => s.life > 0);
  }
  function ember(p: DOMPoint, dt: number) {
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 30);
    glow.addColorStop(0, '#fff6d8'); glow.addColorStop(0.16, '#ffd27a'); glow.addColorStop(0.4, '#ff8a3a55'); glow.addColorStop(1, '#ff8a3a00');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, 24 + Math.random() * 6, 0, 6.283); ctx.fill();
    if (Math.random() < dt * 34) sparks.push({ x: p.x, y: p.y, vx: (Math.random() - 0.7) * 90, vy: -30 - Math.random() * 110, r: 0.8 + Math.random() * 1.6, life: 1, fade: 1.6, color: '#ffd98a' });
  }

  // ---------------------------------------------------------------- rocket
  let flight: Animation | null = null;
  function fly() {
    if (flight) return;
    const up = launch.offsetTop + launch.offsetHeight * 0.05 - tall * 0.12;
    flight = rocket.animate([{ transform: 'none' }, { transform: 'translate(1%, 1.5%)', offset: 0.12 }, { transform: `translate(${wide * 0.015}px, ${-up}px) rotate(3deg)` }], { duration: 1250, easing: 'cubic-bezier(.6, 0, .8, .6)', fill: 'forwards' });
    flight.onfinish = () => {
      burst(launch.offsetLeft + launch.offsetWidth * 0.5, tall * 0.2, 1.35);
      flight?.cancel();
      // The next one is slipped into the bottle.
      flight = rocket.animate([{ opacity: 0, transform: 'translateY(-7%)' }, { opacity: 0, transform: 'translateY(-7%)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 2000, easing: 'ease-out' });
      flight.onfinish = () => { flight = null; };
    };
  }

  // ---------------------------------------------------------------- running, only while it can be seen
  layout();
  tell(clock());
  new ResizeObserver(() => { layout(); if (still) step(); }).observe(section);

  /** Without motion: the numbers and the length of the fuse are simply right, checked once a second. */
  function step() {
    const t = tell(clock());
    burn(t.arrived ? 1 : 1 - (t.ms % MINUTE) / MINUTE);
  }
  if (still) { step(); setInterval(step, 1000); return; }

  let visible = false, last = 0, minute = -1, nextShow = 0;
  function frame(time: number) {
    if (!visible) return;
    const dt = Math.min((time - last) / 1000, 0.05);
    last = time;
    const now = clock();
    const t = tell(now);
    drawSparks(dt);
    const current = Math.floor(now / MINUTE);
    if (minute >= 0 && current !== minute) fly();
    minute = current;
    if (t.arrived) {
      burn(1);
      if (time > nextShow) { nextShow = time + 1100 + Math.random() * 1500; burst(wide * (0.1 + Math.random() * 0.8), tall * (0.12 + Math.random() * 0.35), 0.8 + Math.random() * 0.5); }
    } else {
      ember(burn(1 - (t.ms % MINUTE) / MINUTE), dt);
    }
    requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting === visible) return;
    visible = e.isIntersecting;
    minute = -1; // coming back later is not a launch
    if (visible) { last = performance.now(); requestAnimationFrame(frame); }
  }).observe(section);
}
