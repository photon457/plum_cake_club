// The end of every climb: Santa zigzags down the sky, lands on a bank of cloud, says his piece and flies off again.
// He has a canvas of his own, above the words. Nothing on it can be clicked; on a phone, a tap sends him on his way.

type Point = { x: number; y: number };
interface Cues { fly(): void; land(): void; greet(): void; leave(): void; gone(): void }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; snow: boolean }

const WAIT = 2.4; // long enough to read how high you got
const FLY = 5.2, STAY = 4.6, LEAVE = 2.6;

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Where he turns, and how long each leg takes. He enters from the left and comes to rest facing right. */
export function legs(w: number, h: number, size: number, spot: Point): { from: Point; to: Point; share: number }[] {
  const edge = Math.min(size * 0.4, w * 0.3);
  const turns = [{ x: -size * 0.7, y: h * 0.2 }, { x: w - edge, y: h * 0.14 }, { x: edge, y: h * 0.3 }, { x: w - edge, y: h * 0.42 }, { x: Math.min(edge, spot.x - size * 0.45), y: h * 0.36 }, spot];
  const shares = [0.2, 0.21, 0.21, 0.19, 0.19];
  return shares.map((share, i) => ({ from: turns[i], to: turns[i + 1], share }));
}

/** His place at `t` (0 to 1) of the flight down, and which way he faces: 1 right, -1 left, and through 0 as he turns. */
export function flight(path: ReturnType<typeof legs>, t: number): Point & { face: number; turn: number } {
  let start = 0, i = 0;
  while (i < path.length - 1 && t > start + path[i].share) start += path[i++].share;
  const { from, to, share } = path[i], part = clamp((t - start) / share, 0, 1);
  const way = Math.sign(to.x - from.x), dive = Math.sin(part * Math.PI);
  // He swings round over the last and first tenth of two legs.
  const swing = i > 0 && part < 0.12 ? part / 0.12 : 1;
  return {
    x: from.x + (to.x - from.x) * smooth(part),
    y: from.y + (to.y - from.y) * smooth(part) + dive * Math.abs(to.x - from.x) * (i === path.length - 1 ? -0.1 : 0.08),
    face: way * (swing < 1 ? -Math.cos(swing * Math.PI) : 1),
    turn: way * Math.cos(part * Math.PI) * (i === path.length - 1 ? -0.14 : 0.16) * Math.min(1, part * 6),
  };
}

export function createVisit(canvas: HTMLCanvasElement, bubble: HTMLElement, cues: Cues) {
  const c = canvas.getContext('2d')!;
  const sleigh = new Image(), cloud = new Image();
  sleigh.src = '/assets/landing/sleigh.webp';
  cloud.src = '/assets/chrillion/cloud.webp';
  let phase: 'off' | 'wait' | 'fly' | 'stay' | 'leave' = 'off';
  let t = 0, dust = 0, words = { title: '', line: '' };
  let sparks: Spark[] = [];

  const enter = (next: typeof phase) => { phase = next; t = 0; document.body.dataset.visit = next; };
  function stop() {
    if (phase === 'off') return;
    const heard = phase !== 'wait';
    enter('off');
    delete document.body.dataset.visit;
    canvas.hidden = true;
    bubble.hidden = true;
    sparks = [];
    if (heard) cues.gone();
  }
  function go() { enter('leave'); bubble.hidden = true; cues.leave(); }

  return {
    start(title: string, line: string) { stop(); words = { title, line }; enter('wait'); },
    stop,
    /** A tap where he covers the results: he goes, and they come back. Beside the words he is in nobody's way. */
    hurry() { if (canvas.clientWidth > canvas.clientHeight && canvas.clientWidth > 620) return; if (phase === 'stay' && t > 0.6) go(); else if (phase === 'fly') stop(); },
    draw(dt: number, still: boolean) {
      if (phase === 'off') return;
      t += dt;
      if (phase === 'wait') {
        if (t < WAIT || !sleigh.complete || !cloud.complete) return;
        canvas.hidden = false;
        enter(still ? 'stay' : 'fly');
        if (still) greet(); else cues.fly();
      }
      const ratio = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, w, h);

      const beside = w > h && w > 620;
      const size = beside ? Math.min(w * 0.4, h * 0.95, 560) : Math.min(w * 0.82, h * 0.5, 480);
      const tall = size * 0.391;
      const spot = { x: beside ? w * 0.73 : w / 2, y: h * (beside ? 0.62 : 0.54) };

      if (phase === 'fly' && t >= FLY) { enter('stay'); cues.land(); puff(spot, size, tall); greet(); }
      if (phase === 'stay' && t >= STAY) go();
      if (phase === 'leave' && t >= LEAVE) return stop();

      let pose = { ...spot, face: 1, turn: 0 }, scale = 1, alpha = 1, bank = 1, dip = 0;
      if (phase === 'fly') {
        pose = flight(legs(w, h, size, spot), t / FLY);
        scale = 0.42 + 0.58 * smooth(t / FLY);
        bank = smooth(clamp((t - FLY + 1.5) / 1.3, 0, 1));
      } else if (phase === 'stay') {
        dip = still ? 0 : Math.exp(-t * 3.2) * Math.sin(t * 11) * tall * 0.16;
        pose.y += dip;
        if (still) alpha = bank = clamp(t / 0.5, 0, 1);
      } else if (still) alpha = bank = clamp(1 - t / 0.5, 0, 1);
      else {
        const part = t / LEAVE, run = part * part;
        pose = { x: spot.x + run * (w - spot.x + size * 1.1), y: spot.y - Math.sin(Math.min(1, part * 1.05) * Math.PI / 2) ** 3 * (spot.y + tall) * 0.92, face: 1, turn: -0.3 * Math.sin(Math.min(1, part * 1.6) * Math.PI / 2) };
        scale = 1 - 0.35 * part;
        bank = 1 - smooth(clamp((part - 0.25) / 0.6, 0, 1));
      }

      // Gold off the runners while he moves
      if (!still && phase !== 'stay') {
        for (dust += dt * 85; dust > 1; dust--) {
          const back = pose.face * size * scale * (0.1 + Math.random() * 0.35);
          sparks.push({ x: pose.x - back, y: pose.y + tall * scale * (0.2 + Math.random() * 0.3), vx: -pose.face * 30 + (Math.random() - 0.5) * 40, vy: 20 + Math.random() * 45, age: 0, life: 0.7 + Math.random() * 0.8, size: 1 + Math.random() * 2.4, snow: false });
        }
      }
      sparks = sparks.filter((s) => (s.age += dt) < s.life);
      for (const s of sparks) {
        s.x += s.vx * dt; s.y += s.vy * dt; if (s.snow) s.vy += 260 * dt;
        c.globalAlpha = 1 - s.age / s.life; c.fillStyle = s.snow ? '#fff3e2' : s.size > 2 ? '#ffd27a' : '#fff0c9';
        c.beginPath(); c.arc(s.x, s.y, s.size, 0, 7); c.fill();
      }

      const clouds = (list: [number, number, number][]) => {
        for (const [x, y, wide] of list) {
          const cw = size * wide, ch = cw * (cloud.naturalHeight / (cloud.naturalWidth || 1));
          c.globalAlpha = bank; c.drawImage(cloud, spot.x + x * size - cw / 2, spot.y + tall * (0.5 + y) + dip * 0.6 + (1 - bank) * h * 0.3 - ch * 0.32, cw, ch);
        }
      };
      if (bank > 0) clouds([[-0.3, 0.06, 0.62], [0.32, 0.04, 0.6]]);
      c.save(); c.globalAlpha = alpha; c.translate(pose.x, pose.y); c.rotate(pose.turn); c.scale(scale * (Math.abs(pose.face) < 0.08 ? 0.08 : pose.face), scale);
      c.drawImage(sleigh, -size / 2, -tall / 2, size, tall); c.restore();
      if (bank > 0) clouds([[0.02, 0.3, 0.7], [-0.46, 0.34, 0.42], [0.47, 0.34, 0.4]]);
      c.globalAlpha = 1;

      if (phase === 'stay') {
        // Over Santa, who sits at the back of the sleigh, but never off the screen
        const santa = spot.x - size * 0.3, half = bubble.offsetWidth / 2, middle = clamp(santa + half * 0.45, half + 14, w - half - 14);
        bubble.style.left = `${middle - half}px`;
        bubble.style.top = `${Math.max(70, spot.y - tall * 0.5 - 20 - bubble.offsetHeight)}px`;
        bubble.style.setProperty('--tail', `${clamp(santa - middle + half, 26, half * 2 - 26)}px`);
      }
    },
  };

  function greet() {
    bubble.hidden = false;
    bubble.replaceChildren(Object.assign(document.createElement('strong'), { textContent: words.title }), Object.assign(document.createElement('span'), { textContent: words.line }));
    cues.greet();
  }
  function puff(spot: Point, size: number, tall: number) {
    for (let i = 0; i < 60; i++) {
      const side = Math.random() * 2 - 1;
      sparks.push({ x: spot.x + side * size * 0.45, y: spot.y + tall * 0.45, vx: side * 150, vy: -60 - Math.random() * 170, age: 0, life: 0.6 + Math.random() * 0.7, size: 1.5 + Math.random() * 3.5, snow: true });
    }
  }
}
