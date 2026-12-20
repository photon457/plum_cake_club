// Playing with thumbs: the left one walks (a gentle push sneaks), the right one looks around, and a few buttons do the rest.
const REACH = 52; // px from the middle of the stick to its edge
const CREEP = 0.68; // pushed less than this, you sneak

export interface Touch {
  /** Where the stick points: forward and to the right, or both 0. */
  stick: { forward: number; strafe: number; sneak: boolean };
  show(on: boolean): void;
  /** What the big button would do now, or '' if there is nothing near. */
  use(label: string, chappals: number): void;
}

/** Calls `onFirst` when a finger first touches the page, so a laptop with a touch screen can use either. */
export function createTouch(canvas: HTMLCanvasElement, look: (dx: number, dy: number) => void, keys: Set<string>, press: (code: string) => void, onFirst: () => void): Touch {
  const panel = document.getElementById('touch')!, pad = document.getElementById('stick')!, knob = pad.firstElementChild as HTMLElement;
  const useButton = document.getElementById('touch-use') as HTMLButtonElement, thrower = document.getElementById('touch-throw') as HTMLButtonElement;
  const stick = { forward: 0, strafe: 0, sneak: false };
  let wanted = false, on = false, walker = -1, looker = -1, home = { x: 0, y: 0 }, last = { x: 0, y: 0 };

  const start = () => { if (on) return; on = true; document.body.classList.add('touch'); panel.hidden = !wanted; onFirst(); };
  if (matchMedia('(pointer: coarse)').matches) start();
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') start(); }, true);

  function push(x: number, y: number) {
    const far = Math.hypot(x, y), k = far > REACH ? REACH / far : 1, strength = Math.min(1, far / REACH);
    const still = strength < 0.16;
    stick.forward = still ? 0 : -y * k / REACH;
    stick.strafe = still ? 0 : x * k / REACH;
    stick.sneak = !still && strength < CREEP;
    knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
    pad.classList.toggle('loud', strength >= CREEP);
  }
  function letGo() {
    walker = -1;
    push(0, 0);
    pad.style.left = pad.style.top = '';
    pad.classList.remove('held');
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !wanted) return;
    // The stick appears under the thumb, wherever that is on the left.
    if (e.clientX < innerWidth * 0.45 && walker < 0) {
      walker = e.pointerId;
      home = { x: e.clientX, y: e.clientY };
      pad.style.left = `${home.x}px`;
      pad.style.top = `${home.y}px`;
      pad.classList.add('held');
    } else if (looker < 0) { looker = e.pointerId; last = { x: e.clientX, y: e.clientY }; }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === walker) push(e.clientX - home.x, e.clientY - home.y);
    else if (e.pointerId === looker) { look((e.clientX - last.x) * 1.9, (e.clientY - last.y) * 1.7); last = { x: e.clientX, y: e.clientY }; }
  });
  for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, (e) => { if (e.pointerId === walker) letGo(); if (e.pointerId === looker) looker = -1; });

  for (const b of panel.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    const code = b.dataset.key!, hold = 'hold' in b.dataset;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (hold) { keys.add(code); b.setPointerCapture(e.pointerId); } else press(code); });
    if (hold) for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, () => keys.delete(code));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  return {
    stick,
    show(next) {
      if (next === wanted) return;
      wanted = next;
      panel.hidden = !(on && wanted);
      if (!next) { letGo(); looker = -1; keys.delete('KeyN'); }
    },
    use(label, chappals) {
      const text = label ? label[0].toUpperCase() + label.slice(1) : '';
      if (useButton.textContent !== text) useButton.textContent = text;
      useButton.hidden = !text;
      thrower.disabled = chappals < 1;
      const left = `Throw (${chappals})`;
      if (thrower.textContent !== left) thrower.textContent = left;
    },
  };
}

/** Phones: hide the browser's own bars while playing. iPhones do not allow it, and that is fine. */
export function fillScreen() {
  if (!document.body.classList.contains('touch') || document.fullscreenElement) return;
  try { void Promise.resolve(document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })).catch(() => {}); } catch { /* not allowed */ }
}
