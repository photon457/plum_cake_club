import { useEffect, useRef } from 'react';

type Draw = (c: CanvasRenderingContext2D, wide: number, tall: number, dt: number) => void;

/** A full-screen canvas. `make` sets a scene up and returns what to draw each frame. */
function Canvas({ make, className }: { make: () => Draw; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, c = canvas.getContext('2d')!, draw = make();
    let wide = 0, tall = 0, last = performance.now(), frame = 0;
    const paint = (dt: number) => { c.clearRect(0, 0, wide, tall); draw(c, wide, tall, dt); };
    const size = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      wide = innerWidth; tall = innerHeight;
      canvas.width = wide * dpr; canvas.height = tall * dpr;
      c.scale(dpr, dpr);
      paint(0);
    };
    const loop = (now: number) => {
      paint(Math.min((now - last) / 1000, 0.05));
      last = now;
      frame = requestAnimationFrame(loop);
    };
    size();
    addEventListener('resize', size);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) frame = requestAnimationFrame(loop);
    return () => { removeEventListener('resize', size); cancelAnimationFrame(frame); };
  }, [make]);
  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none fixed inset-0 h-full w-full ${className}`} />;
}

function snowfall(): Draw {
  // x and y run from 0 to 1, so turning the phone keeps every flake on screen
  const flakes = Array.from({ length: 70 }, () => {
    const near = Math.random() ** 2.4;
    return { x: Math.random(), y: Math.random(), r: 0.9 + near * 2.8, v: 18 + near * 42, sway: Math.random() * 6.28 };
  });
  return (c, wide, tall, dt) => {
    c.fillStyle = '#fffaf0';
    for (const f of flakes) {
      f.sway += dt * 0.7;
      f.y = (f.y + (f.v * dt) / tall) % 1.01;
      c.globalAlpha = 0.22 + f.r * 0.12;
      c.beginPath();
      c.arc(f.x * wide + Math.sin(f.sway) * f.r * 6, f.y * tall, f.r, 0, 6.283);
      c.fill();
    }
  };
}

const SPARKS = ['#eeb94f', '#ffe9ad', '#fffaf0', '#ff5a5f', '#5fd39b'];
function fireworks(): Draw {
  let sparks: { x: number; y: number; vx: number; vy: number; life: number; colour: string }[] = [];
  let left = 12, wait = 0;
  return (c, wide, tall, dt) => {
    wait -= dt;
    if (left > 0 && wait <= 0 && dt > 0) {
      left--;
      wait = 0.2 + Math.random() * 0.35;
      const x = wide * (0.15 + Math.random() * 0.7), y = tall * (0.1 + Math.random() * 0.45), colour = SPARKS[left % SPARKS.length];
      for (let i = 0; i < 46; i++) {
        const turn = Math.random() * 6.283, speed = 60 + Math.random() * 190;
        sparks.push({ x, y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed, life: 0.9 + Math.random() * 0.8, colour });
      }
    }
    sparks = sparks.filter((s) => (s.life -= dt) > 0);
    for (const s of sparks) {
      s.vx *= 1 - 1.4 * dt;
      s.vy = s.vy * (1 - 1.4 * dt) + 130 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      c.globalAlpha = Math.min(1, s.life * 1.6) * (Math.random() < 0.25 ? 0.4 : 1);
      c.fillStyle = s.colour;
      c.beginPath();
      c.arc(s.x, s.y, 2.4, 0, 6.283);
      c.fill();
    }
  };
}

export const Snow = () => <Canvas make={snowfall} className="-z-10" />;
export const Fireworks = () => <Canvas make={fireworks} className="z-20" />;
