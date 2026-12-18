import './style.css';
import { startMic, type Mic } from './audio/mic';
import { createSfx, type Sfx } from './audio/sfx';
import { CONFIG } from './config';
import { type Look, steer } from './game/follow';
import { type Quality, createScene } from './game/scene';
import { createCustomizer, loadLook } from './ui/customize';
import { introAt } from './ui/intro';
import { createMinimap } from './ui/minimap';
import { askAmmachi, fetchDiary, hasBackend } from './net/http';
import { isActive } from './sim/events';
import { type Cue, type Difficulty, type Game, FAMILY_NAMES, answerExcuse, choiceAt, createGame, scoreOf, smell, stepGame, tensionOf } from './sim/game';
import { ROOMS, distance, levelOf, shiftLevel } from './sim/grid';

const el = (id: string) => document.getElementById(id)!;
const canvas = el('game') as HTMLCanvasElement;
// Graphics quality is chosen on the title screen and kept; changing it reloads, since shadows and glow are built once.
const qualitySelect = el('quality') as HTMLSelectElement;
const savedQuality = new URLSearchParams(location.search).get('quality') ?? (new URLSearchParams(location.search).has('low') ? 'low' : localStorage.getItem('appachan.quality'));
const quality: Quality = savedQuality === 'low' || savedQuality === 'high' ? savedQuality : 'medium';
qualitySelect.value = quality;
qualitySelect.addEventListener('change', () => { localStorage.setItem('appachan.quality', qualitySelect.value); location.replace(location.pathname + location.search.replace(/[?&](quality|low)(=[^&]*)?/g, '')); });
const fill = el('loading-fill');
const view = await createScene(canvas, quality, (fraction) => { fill.style.width = `${Math.round(fraction * 100)}%`; el('loading-text').textContent = `Lighting the lamps… ${Math.round(fraction * 100)}%`; });
el('loading').hidden = true;
(el('useMic') as HTMLButtonElement).disabled = false;
(el('useKeys') as HTMLButtonElement).disabled = false;
view.setLook(loadLook());
createCustomizer(el('look'), (look) => view.setLook(look));
const drawMap = createMinimap(el('map') as HTMLCanvasElement);

const keys = new Set<string>();
const pressed = new Set<string>(); // keys that act once per press
// Where the camera looks. It starts facing the house, north of the gate.
const look: Look = { yaw: -Math.PI / 2, pitch: 0.3, distance: 2.8 };

function turn(dx: number, dy: number) {
  look.yaw += dx * 0.0028;
  look.pitch = Math.max(-0.2, Math.min(0.9, look.pitch + dy * 0.0022));
}

/** Hides the cursor so the mouse turns the camera. Browsers only allow this after a click. */
function captureMouse() {
  try {
    void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
  } catch {
    // Some browsers refuse; dragging still turns the camera.
  }
}
canvas.addEventListener('click', () => { if (playing && !asking) captureMouse(); });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (e.buttons === 1 && e.target === canvas)) turn(e.movementX, e.movementY);
});
addEventListener('wheel', (e) => { look.distance = Math.max(1.4, Math.min(4.5, look.distance + Math.sign(e.deltaY) * 0.3)); }, { passive: true });
let sfx: Sfx | null = null;
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return; // typing an excuse or a name
  keys.add(e.code);
  if (!e.repeat) pressed.add(e.code);
  if (e.code === 'KeyV' && !e.repeat) look.distance = look.distance > 2.8 ? 2 : 4;
  if (e.code === 'KeyM' && !e.repeat) sfx?.toggleMute();
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => view.engine.resize());

// ?seed=123 replays the same night.
const fixedSeed = new URLSearchParams(location.search).get('seed');
const difficulty = () => (el('difficulty') as HTMLSelectElement).value as Difficulty;
const newGame = () => createGame(fixedSeed ? Number(fixedSeed) : Math.floor(Math.random() * 2 ** 31), difficulty());
let state = newGame();
let mic: Mic | null = null;
let playing = false;
let stride = 0;
let snoreIn = 2;
let cricketIn = 1;
let heartIn = 0;
const far = { frog: 4, owl: 20, bell: 35, distantCarol: 70 }; // seconds until each far-off sound
let subtitleLeft = 0;

const axis = (minus: string[], plus: string[]) =>
  Number(plus.some((k) => keys.has(k))) - Number(minus.some((k) => keys.has(k)));

/** Plays a sound, quieter and to one side the further it is from the player. */
function playCue(cue: Cue) {
  // A sound from the other floor comes through the ceiling: quieter, as if directly above or below.
  const pos = shiftLevel(cue.pos, levelOf(cue.pos), levelOf(state.player));
  const far = distance(pos, state.player) + (levelOf(cue.pos) === levelOf(state.player) ? 0 : 6);
  const everywhere = ['carol', 'bells', 'ghost', 'powerCut', 'win', 'lose', 'cake', 'key', 'thunder'].includes(cue.name);
  const volume = everywhere ? 0.8 : Math.max(0.12, 1 - far / 18);
  const pan = everywhere ? 0 : (pos.x - state.player.x) / 10;
  sfx?.play(cue.name, volume, pan);
  if (!cue.text) return;
  const who = cue.name.startsWith('voice-') ? (cue.name.slice(6) as keyof typeof FAMILY_NAMES) : null;
  el('subtitle').textContent = who ? `${FAMILY_NAMES[who]}: “${cue.text}”` : `“${cue.text}”`;
  subtitleLeft = 3;
  sfx?.say(cue.text, who === 'appachan' ? 0.5 : who === 'uncle' ? 0.8 : 1.4, volume);
}

function ambience(dt: number, moving: boolean, sneaking: boolean) {
  stride -= dt;
  if (moving && stride <= 0) {
    sfx?.play('step', sneaking ? 0.15 : 0.7);
    stride = sneaking ? 0.55 : 0.34;
  }
  snoreIn -= dt;
  const appachan = state.adults[0];
  if (snoreIn <= 0 && appachan.state === 'sleep') {
    const heard = shiftLevel(appachan.pos, levelOf(appachan.pos), levelOf(state.player));
    const floors = levelOf(appachan.pos) === levelOf(state.player) ? 0 : 6;
    sfx?.play('snore', Math.max(0, 0.8 - (distance(heard, state.player) + floors) / 20), (heard.x - state.player.x) / 10);
    snoreIn = 4.5;
  }
  cricketIn -= dt;
  if (cricketIn <= 0) {
    sfx?.play('cricket', 0.6);
    cricketIn = 1 + Math.random() * 2;
  }
  for (const name of Object.keys(far) as (keyof typeof far)[]) {
    far[name] -= dt;
    if (far[name] <= 0) {
      sfx?.play(name, 0.7);
      far[name] = { frog: 3 + Math.random() * 6, owl: 25 + Math.random() * 40, bell: 40 + Math.random() * 40, distantCarol: 90 + Math.random() * 90 }[name];
    }
  }
  sfx?.fan(!isActive(state, 'powerCut'));
  sfx?.rain(isActive(state, 'rain'));
  heartIn -= dt;
  const tension = tensionOf(state);
  if (tension > 0.3 && heartIn <= 0) {
    sfx?.play('heart', 0.4 + tension * 0.6);
    heartIn = 1.1 - tension * 0.6;
  }
  subtitleLeft -= dt;
  if (subtitleLeft <= 0) el('subtitle').textContent = '';
}

// ----- Caught: Ammachi asks what you are doing here -----
const excuseInput = el('excuse-text') as HTMLInputElement;
let asking: { game: Game; left: number; sent: boolean; recording: Promise<string> | null } | null = null;

function roomName() {
  const here = levelOf(state.player);
  const rooms = ROOMS.filter((r) => levelOf(r.pos) === here);
  if (here === 0 && state.player.y > 21) return 'the verandah';
  return rooms.reduce((a, b) => (distance(state.player, a.pos) < distance(state.player, b.pos) ? a : b)).name;
}

function openExcuse() {
  keys.clear();
  document.exitPointerLock(); // the excuse buttons need the cursor
  asking = { game: state, left: 10, sent: false, recording: hasBackend && mic ? mic.record(6) : null };
  excuseInput.value = '';
  excuseInput.disabled = false;
  el('excuse-answers').hidden = false;
  el('excuse-reply').textContent = '';
  el('excuse-hint').textContent = asking.recording
    ? 'Speak your excuse now. The clip is sent to the game server to be judged, and is not stored.'
    : 'Type your excuse and press Enter, or pick one.';
  el('excuse').hidden = false;
  excuseInput.focus();
}

async function sendExcuse() {
  if (!asking || asking.sent) return;
  const mine = asking;
  mine.sent = true;
  excuseInput.disabled = true;
  el('excuse-answers').hidden = true;
  el('excuse-timer').textContent = '';
  el('excuse-reply').textContent = 'Ammachi stares at you…';
  const request = { audioBase64: (await mine.recording) ?? '', holdingCake: mine.game.hasCake, room: roomName() };
  const verdict = await askAmmachi(request, excuseInput.value);
  if (asking !== mine) return;
  el('excuse-reply').textContent = `Ammachi: “${verdict.reply}”`;
  if (verdict.audioUrl) void new Audio(verdict.audioUrl).play().catch(() => {});
  else sfx?.say(verdict.reply, 1.4, 1);
  setTimeout(() => {
    if (asking !== mine) return;
    asking = null;
    el('excuse').hidden = true;
    excuseInput.blur();
    answerExcuse(mine.game, verdict.believed);
    finishIfOver();
    drawHud();
    if (playing) captureMouse();
  }, 3500);
}

function tickExcuse(dt: number) {
  if (!asking) openExcuse();
  if (!asking || asking.sent) return;
  asking.left -= dt;
  el('excuse-timer').textContent = String(Math.max(0, Math.ceil(asking.left)));
  if (asking.left <= 0) void sendExcuse();
}

excuseInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') void sendExcuse(); });
el('excuse-send').addEventListener('click', () => void sendExcuse());
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-excuse]')) {
  button.addEventListener('click', () => {
    excuseInput.value = button.dataset.excuse!;
    void sendExcuse();
  });
}

// ----- The end: score and Appachan's Diary -----
function finishIfOver() {
  if (!state.over || !playing) return;
  playing = false;
  document.exitPointerLock();
  state.cues.splice(0).forEach(playCue);
  if (state.time >= CONFIG.round.seconds) sfx?.play('rooster');
  showEnd(state);
}

async function showDiary(game: Game) {
  el('diary').hidden = false;
  el('diary-text').textContent = 'Appachan is writing…';
  el('read-diary').hidden = true;
  const name = (el('name') as HTMLInputElement).value.trim().slice(0, 20) || 'The little cousin';
  const { diary, audioUrl } = await fetchDiary({
    names: [name], result: game.over!.win ? 'win' : 'lose', score: scoreOf(game),
    seconds: Math.round(game.time), events: game.log,
  });
  if (game !== state) return; // a new round has started
  el('diary-text').textContent = diary;
  el('read-diary').hidden = false;
  el('read-diary').onclick = () => {
    if (audioUrl) void new Audio(audioUrl).play().catch(() => {});
    else sfx?.say(diary, 0.5, 1);
  };
}

function update(dt: number) {
  if (state.questioning) {
    state.cues.splice(0).forEach(playCue);
    tickExcuse(dt);
    return;
  }
  // Q and R turn the camera for anyone without a mouse.
  turn(axis(['KeyQ'], ['KeyR']) * 900 * dt, 0);
  const { dx, dy } = steer(
    look.yaw,
    axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
    axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
  );
  const sneaking = keys.has('ShiftLeft') || keys.has('ShiftRight');
  let voice = mic?.level() ?? 0;
  // Do not let the game's own speakers wake the house.
  if (sfx?.speaking() && voice < 0.6) voice = 0;
  const before = state.player;
  stepGame(state, {
    dx, dy, sneak: sneaking,
    interact: pressed.has('KeyE'),
    throw: pressed.has('KeyF'),
    aim: look.yaw,
    voice: Math.max(voice, keys.has('KeyN') ? 0.8 : 0),
  }, dt);
  pressed.clear();
  state.cues.splice(0).forEach(playCue);
  ambience(dt, state.player !== before && (state.player.x !== before.x || state.player.y !== before.y), sneaking);
  drawHud();
  finishIfOver();
}

const ADULT_TEXT = { sleep: 'asleep', stir: 'stirring…', search: 'searching', chase: 'SAW YOU!', return: 'going to bed' };

function meter(id: string, value: number, text: string) {
  el(`wake-${id}`).style.width = `${value * 100}%`;
  el(`state-${id}`).textContent = text;
}

function drawHud() {
  el('noise').style.width = `${state.loudness * 100}%`;
  for (const id of ['appachan', 'ammachi', 'uncle', 'aunty'] as const) {
    const adult = state.adults.find((a) => a.id === id);
    el(`row-${id}`).hidden = !adult;
    if (adult) meter(id, adult.wake, ADULT_TEXT[adult.state]);
  }
  meter('kuttan', state.dog.wake, state.dog.barking > 0 ? 'BARKING!' : state.dog.wake > 0.35 ? 'ears up' : 'asleep');
  el('smell').style.width = `${smell(state) * 100}%`;

  // Midnight to 5 am, squeezed into one round.
  const minutes = Math.floor((state.time / CONFIG.round.seconds) * 300);
  el('clock').textContent = `${Math.floor(minutes / 60) || 12}:${String(minutes % 60).padStart(2, '0')} am`;
  el('goal').textContent = `${levelOf(state.player) ? 'First floor' : 'Ground floor'} · ${state.hasCake ? 'Run back to the gate with the cake' : state.hasKey ? 'You have the key. Find the cake upstairs' : 'Find the plum cake upstairs'}`;
  el('chappals').textContent = String(state.chappals);
  const items = [state.oil && `oil can ×${state.oil}`, state.bone && `bone ×${state.bone}`, state.snacks && `snacks eaten ${state.snacks}`].filter(Boolean);
  el('items').textContent = items.length ? `Carrying: ${items.join(' · ')}` : '';

  const choice = choiceAt(state);
  el('prompt').textContent = choice ? `E: ${choice.label}` : '';
  const left = Math.ceil(CONFIG.breath.seconds - state.breath);
  el('toast').textContent = state.holding ? (state.snoring > 0 ? 'Keep snoring…' : left > 0 ? `Hold your breath… ${left} (or snore softly)` : 'Hold your breath…') : state.messageLeft > 0 ? state.message : '';
}

function showEnd(game: Game) {
  const over = game.over!;
  el('name-row').hidden = true;
  el('title').textContent = over.win ? 'You got the cake!' : 'Caught out';
  el('message').textContent = over.win ? `${over.reason} ${'★'.repeat(over.stars)}${'☆'.repeat(3 - over.stars)} · ${scoreOf(game)} points` : over.reason;
  el('useMic').textContent = 'Play again';
  el('useMic').hidden = false;
  el('useKeys').hidden = true;
  el('overlay').hidden = false;
  void showDiary(game);
}

// ----- The opening film, shown before the first night -----
let film: { time: number; heard: number } | null = null;
let introSeen = false;

function playIntro() {
  state = newGame();
  el('overlay').hidden = true;
  el('hud').hidden = true;
  el('film').hidden = false;
  view.setCutscene(true);
  sfx?.film(true);
  film = { time: 0, heard: -1 };
}

function endIntro() {
  film = null;
  introSeen = true;
  el('film').hidden = true;
  view.setCutscene(false);
  sfx?.film(false);
  start();
}

el('film-skip').addEventListener('click', () => { if (film) endIntro(); });
addEventListener('keydown', (e) => { if (film && (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) endIntro(); });

function tickIntro(dt: number) {
  if (!film) return null;
  film.time += dt;
  const now = introAt(film.time);
  if (!now) { endIntro(); return null; }
  if (film.heard !== now.index) {
    film.heard = now.index;
    if (now.scene.sound) sfx?.play(now.scene.sound, 0.6);
    el('film-caption').textContent = now.scene.caption;
    el('film-small').textContent = now.scene.small ?? '';
  }
  el('film-text').style.opacity = String(now.fade);
  if (Math.random() < dt * 0.6) sfx?.play('cricket', 0.5);
  return now.shot;
}

function start() {
  if (!introSeen) return playIntro();
  state = newGame();
  asking = null;
  el('excuse').hidden = true;
  el('diary').hidden = true;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  keys.clear();
  pressed.clear();
  drawHud();
  el('overlay').hidden = true;
  el('hud').hidden = false;
  (document.activeElement as HTMLElement | null)?.blur();
  Object.assign(look, { yaw: -Math.PI / 2, pitch: 0.3 });
  playing = true;
  captureMouse();
}

/** Sound can only start from a click, so it is set up on the first one. */
function sound() {
  sfx ??= createSfx();
  void sfx.resume();
}

let micChosen: boolean | null = null;
el('useMic').addEventListener('click', async () => {
  sound();
  if (micChosen === null) {
    micChosen = true;
    el('message').textContent = 'Stay quiet for 3 seconds while we listen to your room…';
    el('useMic').hidden = el('useKeys').hidden = true;
    try {
      mic = await startMic();
    } catch (error) {
      console.warn('Microphone unavailable', error);
      micChosen = false;
      el('message').textContent = 'No microphone. Hold N to make noise instead.';
      el('useKeys').hidden = false;
      return;
    }
    el('useMic').hidden = false;
  }
  start();
});
el('useKeys').addEventListener('click', () => { sound(); micChosen = false; start(); });

view.engine.runRenderLoop(() => {
  // Cap the step so a background tab cannot teleport anyone through a wall.
  const dt = Math.min(view.engine.getDeltaTime() / 1000, 0.05);
  const shot = tickIntro(dt);
  if (playing) update(dt);
  view.render(state, dt, look, shot ?? undefined);
  drawMap(state, look.yaw);
  el('map').style.visibility = film ? 'hidden' : '';
  el('mouse-hint').hidden = !playing || !!asking || document.pointerLockElement === canvas;
});

// Dev hook: lets tests read the state and advance time when the tab is not drawing frames.
if (import.meta.env.DEV) {
  Object.assign(window, {
    game: () => state,
    seekFilm(t: number) { if (film) film.time = t; },
    look,
    stats: () => view.stats(),
    scene: () => view.scene,
    step(seconds: number) {
      for (let t = 0; t < seconds && playing; t += 1 / 60) { update(1 / 60); view.render(state, 1 / 60, look); }
      view.render(state, 0, look);
      drawMap(state, look.yaw);
    },
  });
}
