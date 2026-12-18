import './style.css';
import { startMic, type Mic } from './audio/mic';
import { createSfx, type Sfx } from './audio/sfx';
import { allLines, pickLine } from './audio/voices';
import { CONFIG } from './config';
import { type Look, steer } from './game/follow';
import { type Quality, createScene } from './game/scene';
import { createCustomizer, loadLook } from './ui/customize';
import { introAt } from './ui/intro';
import { createMinimap } from './ui/minimap';
import type { TalkLine } from '../../shared/protocol';
import { askAmmachi, fetchDiary, hasBackend } from './net/http';
import { createMirror, readInput, snapshot } from './net/mirror';
import { type Incoming, type Room, hasRooms, openRoom } from './net/room';
import { isActive } from './sim/events';
import {
  type Cousin, type Cue, type Difficulty, type Game, type GuestInput, type Input, FAMILY_NAMES, STILL, addCousin, answerExcuse, carrier, choiceAt,
  createGame, isActiveCousin, removeCousin, scoreOf, smell, stepGame, tensionOf, walkCousin,
} from './sim/game';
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

/** Whose eyes this screen looks through: yours, or another cousin's once you are sent to bed. */
const watched = (): Cousin => (state.me.out && state.cousins.find((c) => !c.out)) || state.me;

const axis = (minus: string[], plus: string[]) =>
  Number(plus.some((k) => keys.has(k))) - Number(minus.some((k) => keys.has(k)));

/** Plays a sound, quieter and to one side the further it is from the player. */
function playCue(cue: Cue) {
  const ears = watched().pos;
  // A sound from the other floor comes through the ceiling: quieter, as if directly above or below.
  const pos = shiftLevel(cue.pos, levelOf(cue.pos), levelOf(ears));
  const far = distance(pos, ears) + (levelOf(cue.pos) === levelOf(ears) ? 0 : 6);
  const everywhere = ['carol', 'bells', 'ghost', 'powerCut', 'win', 'lose', 'cake', 'key', 'thunder'].includes(cue.name);
  const volume = everywhere ? 0.8 : Math.max(0.12, 1 - far / 18);
  const pan = everywhere ? 0 : (pos.x - ears.x) / 10;
  sfx?.play(cue.name, volume, pan);
  if (!cue.line) return;
  const { text, url } = pickLine(cue.line);
  const who = cue.line.split('-')[0];
  const speaker = state.cousins.find((c) => c.id === cue.by);
  const name = { ...FAMILY_NAMES, kunjumon: 'Kunjumon', cousin: !speaker || speaker === state.me ? 'You' : speaker.name }[who];
  el('subtitle').textContent = `${name}: “${text}”`;
  subtitleLeft = 3;
  sfx?.voice(url, volume, pan).catch(() => sfx?.say(text, who === 'appachan' ? 0.5 : who === 'uncle' ? 0.8 : 1.4, volume));
}

function ambience(dt: number, moving: boolean, sneaking: boolean) {
  const ears = watched().pos;
  stride -= dt;
  if (moving && stride <= 0) {
    sfx?.play('step', sneaking ? 0.15 : 0.7);
    stride = sneaking ? 0.55 : 0.34;
  }
  snoreIn -= dt;
  const appachan = state.adults[0];
  if (snoreIn <= 0 && appachan.state === 'sleep') {
    const heard = shiftLevel(appachan.pos, levelOf(appachan.pos), levelOf(ears));
    const floors = levelOf(appachan.pos) === levelOf(ears) ? 0 : 6;
    sfx?.play('snore', Math.max(0, 0.8 - (distance(heard, ears) + floors) / 20), (heard.x - ears.x) / 10);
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
  const tension = tensionOf(state, watched());
  if (tension > 0.3 && heartIn <= 0) {
    sfx?.play('heart', 0.4 + tension * 0.6);
    heartIn = 1.1 - tension * 0.6;
  }
  subtitleLeft -= dt;
  if (subtitleLeft <= 0) el('subtitle').textContent = '';
}

// ----- Caught: Ammachi asks what you are doing here -----
const excuseInput = el('excuse-text') as HTMLInputElement;
type Recording = ReturnType<Mic['record']>;
let answered: Game | null = null; // the night you already explained yourself in; there is one excuse each
let asking: { game: Game; left: number; sent: boolean; recording: Recording | null; history: TalkLine[] } | null = null;

function roomName() {
  const here = levelOf(state.me.pos);
  const rooms = ROOMS.filter((r) => levelOf(r.pos) === here);
  if (here === 0 && state.me.pos.y > 21) return 'the verandah';
  return rooms.reduce((a, b) => (distance(state.me.pos, a.pos) < distance(state.me.pos, b.pos) ? a : b)).name;
}

function openExcuse() {
  keys.clear();
  document.exitPointerLock(); // the excuse buttons need the cursor
  asking = { game: state, left: 0, sent: false, recording: null, history: [] };
  el('excuse-reply').textContent = '';
  el('excuse').hidden = false;
  listen(asking);
}

/** The player's turn to talk. */
function listen(mine: NonNullable<typeof asking>) {
  mine.left = 12;
  mine.sent = false;
  excuseInput.value = '';
  excuseInput.disabled = false;
  el('excuse-answers').hidden = false;
  const recording = hasBackend && mic ? mic.record(10) : null;
  mine.recording = recording;
  el('excuse-hint').textContent = recording
    ? 'Talk to her now; stop and she answers. Your voice is sent to the game server to be understood, and is not stored.'
    : 'Type what you say and press Enter, or pick one.';
  excuseInput.focus();
  // Goes by itself once the player stops talking, unless they chose to type.
  void recording?.clip.then((clip) => {
    if (clip && asking === mine && mine.recording === recording && !excuseInput.value.trim()) void sendExcuse();
  });
}

/** Ammachi says her line; resolves when she has finished, so the mic does not hear her. */
function ammachiSays(reply: string, audioUrl?: string) {
  return new Promise<void>((resolve) => {
    const readingTime = 1500 + reply.length * 60;
    const say = () => {
      setTimeout(resolve, readingTime + 4000); // some browsers never report the end of a line
      if (sfx) sfx.say(reply, 1.4, 1, () => resolve());
    };
    if (audioUrl && sfx) sfx.voice(audioUrl, 1).then(resolve, say);
    else say();
  });
}

async function sendExcuse() {
  if (!asking || asking.sent) return;
  const mine = asking;
  mine.sent = true;
  excuseInput.disabled = true;
  el('excuse-answers').hidden = true;
  el('excuse-timer').textContent = '';
  el('excuse-reply').textContent = 'Ammachi stares at you…';
  // A typed or picked line goes at once; otherwise the recording has ended or is cut off here.
  const typed = excuseInput.value.trim();
  if (typed || mine.left <= 0) mine.recording?.cancel();
  const audioBase64 = typed ? '' : (await mine.recording?.clip) ?? '';
  const request = { audioBase64, holdingCake: mine.game.me.hasCake, room: roomName(), history: mine.history };
  const answer = await askAmmachi(request, typed);
  if (asking !== mine) return;
  const heard = typed || answer.heard || '…';
  el('excuse-hint').textContent = `You: “${heard}”`;
  el('excuse-reply').textContent = `Ammachi: “${answer.reply}”`;
  await ammachiSays(answer.reply, answer.audioUrl);
  if (asking !== mine) return;
  if (!answer.done) {
    mine.history.push({ who: 'child', text: heard }, { who: 'ammachi', text: answer.reply });
    listen(mine);
    return;
  }
  closeExcuse();
  answered = mine.game;
  if (room && !room.host) room.tell({ type: 'answer', believed: answer.believed });
  else answerExcuse(mine.game, mine.game.me, answer.believed);
  finishIfOver();
  drawHud();
  if (playing) captureMouse();
}

function closeExcuse() {
  asking = null;
  el('excuse').hidden = true;
  excuseInput.blur();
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
  if (room?.host) sendSnapshot();
  showEnd(state);
}

async function showDiary(game: Game) {
  el('diary').hidden = false;
  el('diary-text').textContent = 'Appachan is writing…';
  el('read-diary').hidden = true;
  if (mirror) { // the host has the whole story and sends the diary, perhaps before this page opens
    if (hostDiary) writeDiaryPage(hostDiary);
    return;
  }
  const { diary, audioUrl } = await fetchDiary({
    names: game.cousins.map((c) => (c === game.me ? myName() || 'The little cousin' : c.name)), result: game.over!.win ? 'win' : 'lose', score: scoreOf(game),
    seconds: Math.round(game.time), events: game.log,
  });
  if (game !== state) return; // a new round has started
  room?.send(JSON.stringify({ type: 'diary', text: diary }));
  writeDiaryPage(diary, audioUrl);
}

function writeDiaryPage(diary: string, audioUrl?: string) {
  el('diary-text').textContent = diary;
  el('read-diary').hidden = false;
  el('read-diary').onclick = () => {
    if (audioUrl) void new Audio(audioUrl).play().catch(() => {});
    else sfx?.say(diary, 0.5, 1);
  };
}

// ----- Playing together. The host runs the night; guests send where they are and mirror the rest. -----
const myName = () => (el('name') as HTMLInputElement).value.trim().slice(0, 20);
let room: Room | null = null;
let mirror: ReturnType<typeof createMirror> | null = null; // guests only
let hostDiary = '';                                         // guests only
let ready = false;                                          // a guest who has pressed play
let night = 0;
let tick = 0;
let sendIn = 0;
let outbox: Cue[] = [];
const guests = new Map<string, { name: string; input: (GuestInput & { seq: number }) | null; heard: number }>();
let once = { interact: false, throw: false }; // a guest's key presses since the last message

function sendSnapshot() {
  room!.send(snapshot(state, difficulty(), night, ++tick, outbox));
  outbox = [];
  sendIn = CONFIG.net.sendEvery;
}

/** The host's turn: runs the night with everyone's latest input. */
function hostStep(input: Input, dt: number) {
  const inputs: Record<string, GuestInput> = {};
  for (const [id, guest] of guests) {
    if (!guest.input) continue;
    const silent = performance.now() - guest.heard > CONFIG.net.silence * 1000;
    inputs[id] = silent ? { ...guest.input, moving: false, voice: 0 } : { ...guest.input };
    Object.assign(guest.input, { interact: false, throw: false }); // once per press
  }
  stepGame(state, input, dt, inputs);
  if (!room) return;
  outbox.push(...state.cues);
  if ((sendIn -= dt) <= 0) sendSnapshot();
}

/** A guest's turn: walks at once on this screen and tells the host. */
function guestStep(input: Input, dt: number) {
  mirror!.glide(dt);
  const { me } = state;
  const moving = isActiveCousin(me) && walkCousin(me, input, dt);
  once = { interact: once.interact || input.interact, throw: once.throw || !!input.throw };
  if ((sendIn -= dt) > 0) return;
  sendIn = CONFIG.net.sendEvery;
  room!.tell({
    type: 'input', seq: ++tick, pos: me.pos, facing: me.facing, moving, sneak: input.sneak, voice: input.voice, aim: input.aim ?? me.facing, warp: me.warp, ...once,
  });
  once = { interact: false, throw: false };
}

function onMessage(m: Incoming) {
  if (!room) return;
  if (!room.host) {
    if (m.type === 'closed') return leaveRoom('The host has left, so the room is closed.');
    if (m.type === 'diary' && typeof m.text === 'string') {
      hostDiary = m.text.slice(0, 2000);
      writeDiaryPage(hostDiary);
    }
    if (m.type !== 'snapshot') return;
    const game = mirror!.apply(m as unknown as Parameters<NonNullable<typeof mirror>['apply']>[0]);
    if (ready && game !== state && !game.over) begin(game);
    return;
  }
  if (m.from === undefined) { // from the relay itself
    const id = String(m.id);
    if (m.type === 'arrived') {
      guests.set(id, { name: String(m.name), input: null, heard: 0 });
      if (playing) addCousin(state, id, String(m.name));
    } else if (m.type === 'left') {
      guests.delete(id);
      removeCousin(state, id);
    }
    return showRoom();
  }
  const guest = guests.get(m.from);
  if (!guest) return;
  if (m.type === 'answer') {
    const cousin = state.cousins.find((c) => c.id === m.from);
    if (cousin && playing) answerExcuse(state, cousin, m.believed === true);
  } else if (m.type === 'input') {
    const input = readInput(m);
    if (!input) return;
    // A press counts even if its message is overtaken by a newer one.
    const held = guest.input;
    const newest = held && held.seq > input.seq ? held : input;
    guest.input = { ...newest, interact: input.interact || !!held?.interact, throw: input.throw || !!held?.throw };
    guest.heard = performance.now();
  }
}

function showRoom(note = '') {
  const line = el('room');
  line.textContent = '';
  if (room) {
    const code = document.createElement('strong');
    code.textContent = room.code;
    const names = [...guests.values()].map((g) => g.name).join(', ');
    line.append('Room ', code, room.host
      ? ` · ${names ? `${names} ${guests.size > 1 ? 'are' : 'is'} here. Press play when everyone is in.` : 'Tell your cousins this code.'}`
      : ready ? ' · Waiting for the host to start…' : ' · You are in. Press play, and the night begins when the host starts it.');
  }
  if (note) line.append(note);
  el('friends').hidden = !hasRooms || room !== null;
  el('night-row').hidden = room !== null && !room.host;
}

function leaveRoom(note: string) {
  const wasHost = room?.host;
  room = null;
  mirror = null;
  ready = false;
  for (const id of guests.keys()) removeCousin(state, id);
  guests.clear();
  if (wasHost && playing) {
    state.say(note); // the host can finish the night alone
  } else {
    playing = false;
    closeExcuse();
    document.exitPointerLock();
    el('overlay').hidden = false;
    el('useMic').hidden = false;
    el('useKeys').hidden = micChosen !== null;
  }
  showRoom(note);
}

async function enterRoom(code?: string) {
  const buttons = ['host', 'join', 'useMic', 'useKeys'].map((id) => el(id) as HTMLButtonElement);
  buttons.forEach((b) => { b.disabled = true; });
  el('room').textContent = 'Connecting…';
  try {
    room = await openRoom(myName() || 'Cousin', code, onMessage, () => leaveRoom('The connection to the game server was lost.'));
    mirror = room.host ? null : createMirror(room.id);
    tick = 0;
    showRoom();
  } catch (error) {
    showRoom((error as Error).message);
  }
  buttons.forEach((b) => { b.disabled = false; });
}
const joinRoom = () => {
  const code = (el('code') as HTMLInputElement).value.trim().toUpperCase();
  if (code.length === 4) void enterRoom(code); else showRoom('A room code has four letters.');
};
el('host').addEventListener('click', () => void enterRoom());
el('join').addEventListener('click', joinRoom);
el('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });

/** What the keys and the microphone say right now. */
function readControls(): Input {
  const { dx, dy } = steer(
    look.yaw,
    axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']),
    axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
  );
  let voice = mic?.level() ?? 0;
  // Do not let the game's own speakers wake the house.
  if (sfx?.speaking() && voice < 0.6) voice = 0;
  return {
    dx, dy,
    sneak: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    interact: pressed.has('KeyE'),
    throw: pressed.has('KeyF'),
    aim: look.yaw,
    voice: Math.max(voice, keys.has('KeyN') ? 0.8 : 0),
  };
}

function update(dt: number) {
  // Q and R turn the camera for anyone without a mouse.
  turn(axis(['KeyQ'], ['KeyR']) * 900 * dt, 0);
  const input = isActiveCousin(state.me) ? readControls() : STILL;
  pressed.clear();
  const before = state.me.pos;
  if (mirror) guestStep(input, dt); else hostStep(input, dt);
  state.cues.splice(0).forEach(playCue);
  if (state.me.questioning && answered !== state) tickExcuse(dt);
  else if (asking && !state.me.questioning) closeExcuse(); // took too long
  ambience(dt, state.me.pos.x !== before.x || state.me.pos.y !== before.y, input.sneak);
  drawHud();
  finishIfOver();
}

const ADULT_TEXT = { sleep: 'asleep', stir: 'stirring…', search: 'searching', chase: 'SAW YOU!', return: 'going to bed' };

function meter(id: string, value: number, text: string) {
  el(`wake-${id}`).style.width = `${value * 100}%`;
  el(`state-${id}`).textContent = text;
}

function drawHud() {
  el('noise').style.width = `${state.me.loudness * 100}%`;
  for (const id of ['appachan', 'ammachi', 'uncle', 'aunty'] as const) {
    const adult = state.adults.find((a) => a.id === id);
    el(`row-${id}`).hidden = !adult;
    if (adult) meter(id, adult.wake, ADULT_TEXT[adult.state]);
  }
  meter('kuttan', state.dog.wake, state.dog.barking > 0 ? 'BARKING!' : state.dog.wake > 0.35 ? 'ears up' : 'asleep');
  el('smell').style.width = `${smell(state, watched()) * 100}%`;

  // Midnight to 5 am, squeezed into one round.
  const minutes = Math.floor((state.time / CONFIG.round.seconds) * 300);
  el('clock').textContent = `${Math.floor(minutes / 60) || 12}:${String(minutes % 60).padStart(2, '0')} am`;
  const { me } = state;
  const eyes = watched();
  const thief = carrier(state);
  const goal = eyes !== me ? `You are in bed. Watching ${eyes.name}`
    : thief === me ? 'Run back to the gate with the cake'
    : thief ? `${thief.name} has the cake. Help them reach the gate`
    : state.hasKey ? 'You have the key. Find the cake upstairs' : 'Find the plum cake upstairs';
  el('goal').textContent = `${levelOf(eyes.pos) ? 'First floor' : 'Ground floor'} · ${goal}`;
  el('chappals').textContent = String(me.chappals);
  const items = [me.oil && `oil can ×${me.oil}`, me.bone && `bone ×${me.bone}`, state.snacks && `snacks eaten ${state.snacks}`].filter(Boolean);
  el('items').textContent = items.length ? `Carrying: ${items.join(' · ')}` : '';
  el('cousins').textContent = state.cousins.filter((c) => c !== me)
    .map((c) => `${c.name}: ${c.out ? 'in bed' : c.questioning ? 'caught!' : c.hasCake ? 'has the cake' : c.hiding ? 'hiding' : levelOf(c.pos) ? 'upstairs' : 'downstairs'}`).join(' · ');

  const choice = choiceAt(state, me);
  el('prompt').textContent = choice ? `E: ${choice.label}` : '';
  const left = Math.ceil(CONFIG.breath.seconds - me.breath);
  el('toast').textContent = me.holding ? (me.snoring > 0 ? 'Keep snoring…' : left > 0 ? `Hold your breath… ${left} (or snore softly)` : 'Hold your breath…') : state.messageLeft > 0 ? state.message : '';
}

function showEnd(game: Game) {
  const over = game.over!;
  el('name-row').hidden = true;
  el('title').textContent = over.win ? (game.cousins.length > 1 ? 'The cousins got the cake!' : 'You got the cake!') : 'Caught out';
  el('message').textContent = over.win ? `${over.reason} ${'★'.repeat(over.stars)}${'☆'.repeat(3 - over.stars)} · ${scoreOf(game)} points` : over.reason;
  el('useMic').textContent = 'Play again';
  el('useMic').hidden = mirror !== null; // only the host starts another night
  el('useKeys').hidden = true;
  el('overlay').hidden = false;
  showRoom();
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

/** The play button. A guest waits here until the host starts. */
function start() {
  if (!mirror && !room && !introSeen) return playIntro();
  if (mirror) {
    ready = true;
    el('useMic').hidden = el('useKeys').hidden = true;
    showRoom();
    return;
  }
  const game = newGame();
  game.me.name = myName() || (room ? 'Host' : 'You');
  for (const [id, guest] of guests) {
    guest.input = null;
    addCousin(game, id, guest.name);
  }
  night++;
  outbox = [];
  begin(game);
}

function begin(game: Game) {
  state = game;
  hostDiary = '';
  closeExcuse();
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
  if (!sfx) {
    sfx = createSfx();
    sfx.preload(allLines().map((l) => l.url));
  }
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

function draw(dt: number, shot?: Parameters<typeof view.render>[3]) {
  const eyes = watched();
  const seen = eyes === state.me ? state : { ...state, me: eyes };
  view.render(seen, dt, look, shot);
  drawMap(seen, look.yaw);
  el('map').style.visibility = film ? 'hidden' : '';
}

showRoom();
view.engine.runRenderLoop(() => {
  // Cap the step so a background tab cannot teleport anyone through a wall.
  const dt = Math.min(view.engine.getDeltaTime() / 1000, 0.05);
  const shot = tickIntro(dt);
  if (playing) update(dt);
  draw(dt, shot ?? undefined);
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
      for (let t = 0; t < seconds && playing; t += 1 / 60) { update(1 / 60); draw(1 / 60); }
      draw(0);
    },
  });
}
