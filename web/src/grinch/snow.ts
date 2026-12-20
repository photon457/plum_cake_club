// Falling snow behind everything. It holds still if the player asked for less motion, and stops in a hidden tab.
export function startSnow(canvas: HTMLCanvasElement, calm: MediaQueryList) {
  const pen = canvas.getContext('2d')!;
  let flakes: { x: number; y: number; r: number; d: number }[] = [], w = 0, h = 0, running = false;
  function paint(t: number) {
    pen.clearRect(0, 0, w, h);
    pen.fillStyle = '#f9ead6';
    for (const f of flakes) {
      pen.globalAlpha = 0.25 + f.r * 0.14;
      pen.beginPath();
      pen.arc((f.x * w + Math.sin(t / 2600 + f.d) * 18 + w) % w, ((f.y + (t / 1000) * (0.012 + f.r * 0.008)) % 1.05) * h, f.r, 0, 7);
      pen.fill();
    }
  }
  function frame(t: number) {
    running = !document.hidden && !calm.matches;
    paint(t);
    if (running) requestAnimationFrame(frame);
  }
  const go = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  function size() {
    const sharp = Math.min(devicePixelRatio, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * sharp; canvas.height = h * sharp;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    flakes = Array.from({ length: Math.min(130, Math.round((w * h) / 7000)) }, () => ({ x: Math.random(), y: Math.random() * 1.05, r: 0.8 + Math.random() ** 2 * 2.6, d: Math.random() * 7 }));
    go();
  }
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', go);
  calm.addEventListener('change', go);
  size();
}
