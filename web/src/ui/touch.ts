// Playing with thumbs: the left one walks (a gentle push sneaks), the right one looks around, and a few buttons do the rest.
const CREEP = 0.68; // the stick pushed less than this, you sneak
const LEARNT = 'appachan.touch-learnt';

export interface Touch {
  /** Where the stick points: forward and to the right, or both 0. */
  stick: { forward: number; strafe: number; sneak: boolean };
  /** 'watch': caught, and following a cousin who is still in. Only the small buttons at the top stay. */
  show(what: 'all' | 'watch' | ''): void;
  /** What the big button would do now, or '' if there is nothing near. */
  use(label: string, chappals: number): void;
  sound(on: boolean): void;
}

export const isTouch = () => document.body.classList.contains('touch');

/** Calls `onFirst` when a finger first touches the page, so a laptop with a touch screen can use either. */
export function createTouch(canvas: HTMLCanvasElement, look: (dx: number, dy: number) => void, keys: Set<string>, press: (code: string) => void, onFirst: () => void): Touch {
  const $ = (id: string) => document.getElementById(id)!;
  const panel = $('touch'), pad = $('stick'), knob = pad.firstElementChild as HTMLElement;
  const useButton = $('touch-use') as HTMLButtonElement, thrower = $('touch-throw') as HTMLButtonElement, left = thrower.querySelector('span')!, sneaker = $('touch-sneak'), speaker = $('touch-sound');
  const stick = { forward: 0, strafe: 0, sneak: false };
  let shown: 'all' | 'watch' | '' = '', on = false, sneaking = false, walker = -1, looker = -1, reach = 52, walking = 0, home = { x: 0, y: 0 }, last = { x: 0, y: 0 };

  const refresh = () => { panel.hidden = !(on && shown); panel.classList.toggle('watching', shown === 'watch'); };
  const start = () => { if (on) return; on = true; document.body.classList.add('touch'); refresh(); onFirst(); };
  if (matchMedia('(pointer: coarse)').matches) start();
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') start(); }, true);

  // The two hints go away one at a time, once each thumb has done its job for a moment. "Help" brings them back.
  // They also go after a while on their own, because they cover what the game is saying.
  const toLearn = { walk: 0, look: 0 };
  let enough: ReturnType<typeof setTimeout> | undefined;
  const teach = (again: boolean) => {
    clearTimeout(enough);
    enough = again && shown === 'all' ? setTimeout(() => teach(false), 14_000) : undefined;
    for (const what of ['walk', 'look'] as const) { toLearn[what] = again ? 1 : 0; $(`teach-${what}`).hidden = !again; }
  };
  function practised(what: 'walk' | 'look', by: number) {
    if (toLearn[what] <= 0) return;
    toLearn[what] -= by;
    if (toLearn[what] > 0) return;
    $(`teach-${what}`).hidden = true;
    if (toLearn.walk <= 0 && toLearn.look <= 0) try { localStorage.setItem(LEARNT, 'yes'); } catch { /* private window */ }
  }
  teach((() => { try { return localStorage.getItem(LEARNT) !== 'yes'; } catch { return true; } })());
  $('touch-help').addEventListener('click', () => teach(toLearn.walk <= 0 && toLearn.look <= 0));

  function push(x: number, y: number) {
    const far = Math.hypot(x, y), k = far > reach ? reach / far : 1, strength = Math.min(1, far / reach);
    const still = strength < 0.16;
    stick.forward = still ? 0 : -y * k / reach;
    stick.strafe = still ? 0 : x * k / reach;
    stick.sneak = !still && (sneaking || strength < CREEP);
    knob.style.transform = `translate(${x * k}px, ${y * k}px)`;
    pad.classList.toggle('loud', !still && !stick.sneak);
    const now = performance.now();
    if (walking) practised('walk', (now - walking) / 900);
    walking = still ? 0 : now;
  }
  function letGo() {
    walker = -1;
    push(0, 0);
    pad.style.left = pad.style.top = '';
    pad.classList.remove('held');
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || shown !== 'all') return;
    // The stick appears under the thumb, wherever that is on the left.
    if (e.clientX < innerWidth * 0.45 && walker < 0) {
      walker = e.pointerId;
      reach = pad.offsetWidth * 0.41;
      home = { x: e.clientX, y: e.clientY };
      pad.style.left = `${home.x}px`;
      pad.style.top = `${home.y}px`;
      pad.classList.add('held');
    } else if (looker < 0) { looker = e.pointerId; last = { x: e.clientX, y: e.clientY }; }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === walker) push(e.clientX - home.x, e.clientY - home.y);
    else if (e.pointerId === looker) {
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      look(dx * 1.9, dy * 1.7);
      last = { x: e.clientX, y: e.clientY };
      practised('look', Math.hypot(dx, dy) / 120);
    }
  });
  for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, (e) => { if (e.pointerId === walker) letGo(); if (e.pointerId === looker) looker = -1; });

  for (const b of panel.querySelectorAll<HTMLButtonElement>('[data-key]')) {
    const code = b.dataset.key!, hold = 'hold' in b.dataset;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (hold) { keys.add(code); b.setPointerCapture(e.pointerId); } else press(code); });
    if (hold) for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, () => keys.delete(code));
    // A screen reader or a switch clicks without touching.
    b.addEventListener('click', (e) => { if (e.detail === 0) { if (hold) { keys.add(code); setTimeout(() => keys.delete(code), 700); } else press(code); } });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  sneaker.addEventListener('click', () => {
    sneaking = !sneaking;
    sneaker.setAttribute('aria-pressed', String(sneaking));
    if (walker >= 0 && (stick.forward || stick.strafe)) push(stick.strafe * reach, -stick.forward * reach);
  });
  return {
    stick,
    show(next) {
      if (next === shown) return;
      shown = next;
      refresh();
      if (next === 'all' && !enough && (toLearn.walk > 0 || toLearn.look > 0)) teach(true); // the clock starts with the night
      if (next !== 'all') { letGo(); looker = -1; keys.delete('KeyN'); }
    },
    use(label, chappals) {
      const text = label ? label[0].toUpperCase() + label.slice(1) : 'Nothing to use here';
      if (useButton.textContent !== text) useButton.textContent = text;
      if (useButton.disabled === Boolean(label)) useButton.disabled = !label;
      if (thrower.disabled !== chappals < 1) thrower.disabled = chappals < 1;
      const count = `Throw (${chappals})`;
      if (left.textContent !== count) left.textContent = count;
    },
    sound(playing) { speaker.textContent = playing ? 'Mute' : 'Unmute'; },
  };
}

/** Phones and tablets: hide the browser's own bars and hold the picture sideways. iPhones allow neither, and that is fine. */
export async function fillScreen(sideways: boolean) {
  if (!isTouch()) return;
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* not allowed */ }
  const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
  try { if (sideways) await orientation?.lock?.('landscape'); else orientation?.unlock?.(); } catch { /* not allowed */ }
}

/** Asks for the device to be turned sideways. Returns whether it is asking right now. */
export function createTilt(): () => boolean {
  const ask = document.getElementById('tilt')!, turn = document.getElementById('tilt-turn')!, tall = matchMedia('(orientation: portrait)');
  let upright = false;
  turn.hidden = !document.documentElement.requestFullscreen || !('lock' in (screen.orientation ?? {}));
  // A tablet's shorter side is 600 px or more.
  document.getElementById('tilt-title')!.textContent = `Turn your ${Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone'} sideways`;
  turn.addEventListener('click', () => { void fillScreen(true); });
  document.getElementById('tilt-stay')!.addEventListener('click', () => { upright = true; void fillScreen(false); });
  return () => {
    // A phone's keyboard can make the page look wide or tall, so leave things alone while someone types.
    const typing = document.activeElement instanceof HTMLInputElement;
    const asking = isTouch() && !upright && tall.matches && !typing;
    if (ask.hidden === asking) { ask.hidden = !asking; if (asking) ask.focus(); }
    return asking;
  };
}
