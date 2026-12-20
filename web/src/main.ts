import './style.css';
import { startMic, type Mic } from './audio/mic';
import { createSfx, type Sfx } from './audio/sfx';
import { allLines, pickLine } from './audio/voices';
import { CONFIG } from './config';
import { type Look, steer } from './game/follow';
import { type Quality, createScene } from './game/scene';
import { createCustomizer, loadLook } from './ui/customize';
import { INTRO, OUTRO, introAt, showcaseShot } from './ui/intro';
import { type Appearance, cleanLook } from '../../shared/appearance';
import { createMinimap } from './ui/minimap';
import { createTilt, createTouch, fillScreen, isTouch } from './ui/touch';
import { codeFor, readCode } from '../../shared/codes';
import { MAX_COUSINS, type TalkLine } from '../../shared/protocol';
import { isElsewhere, sentHere } from './join';
import { askAmmachi, fetchDiary, hasBackend } from './net/http';
import { createMirror, ease, readInput, snapshot } from './net/mirror';
import { type Incoming, type Room, hasRooms, openRoom } from './net/room';
import { isActive, powerOn } from './sim/events';
import {
  type Cousin, type Cue, type Difficulty, type Game, type GuestInput, type Input, FAMILY_NAMES, STILL, addCousin, answerExcuse, carrier, choiceAt,
  createGame, isActiveCousin, removeCousin, scoreOf, smell, stepGame, tensionOf, walkCousin,
} from './sim/game';
import { ROOMS, distance, isCovered, levelOf, shiftLevel } from './sim/grid';

const el = (id: string) => document.getElementById(id)!;

// ----- The menus: one screen at a time over the 3D view -----
type ScreenName = 'home' | 'solo' | 'multi' | 'lobby' | 'look' | 'end';
let screen: ScreenName = 'home';
let lookFrom: ScreenName = 'home'; // where "Done" on the character screen goes back to

function go(to: ScreenName, note = '') {
  if (to === 'look') lookFrom = screen;
  screen = to;
  for (const s of document.querySelectorAll<HTMLElement>('[data-screen]')) s.hidden = s.dataset.screen !== to;
  // The night and graphics choices appear on more than one screen, so the same controls move along.
  for (const slot of ['night', 'graphics']) document.querySelector(`[data-screen="${to}"] [data-slot="${slot}"]`)?.append(el(`${slot}-row`));
  el('overlay').classList.toggle('end', to === 'end');
  if (to !== 'end') el('title').textContent = "Don't Wake Appachan";
  el('note').textContent = note;
  el('overlay').scrollTop = 0;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-go]')) b.addEventListener('click', () => go(b.dataset.go as ScreenName));
el('look-done').addEventListener('click', () => go(lookFrom));

const canvas = el('game') as HTMLCanvasElement;
// Graphics quality is chosen on the title screen and kept; changing it reloads, since shadows and glow are built once.
const qualitySelect = el('quality') as HTMLSelectElement;
const savedQuality = new URLSearchParams(location.search).get('quality') ?? (new URLSearchParams(location.search).has('low') ? 'low' : localStorage.getItem('appachan.quality'));
const quality: Quality = savedQuality === 'low' || savedQuality === 'high' || savedQuality === 'medium' ? savedQuality : matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
qualitySelect.value = quality;
qualitySelect.addEventListener('change', () => { localStorage.setItem('appachan.quality', qualitySelect.value); sessionStorage.setItem('appachan.screen', screen); location.replace(location.pathname + location.search.replace(/[?&](quality|low)(=[^&]*)?/g, '')); });
const fill = el('loading-fill');
const view = await createScene(canvas, quality, (fraction) => { fill.style.width = `${Math.round(fraction * 100)}%`; el('loading-text').textContent = `Lighting the lamps… ${Math.round(fraction * 100)}%`; });
el('loading').hidden = true;
let myLook: Appearance = loadLook();
const looks = new Map<string, Appearance>(); // how the other cousins look, by id
createCustomizer(el('look'), (next) => { myLook = next; state.me.look = next; shareLook(); });
const drawMap = createMinimap(el('map') as HTMLCanvasElement);

let sfx: Sfx | null = null;
const excuseInput = el('excuse-text') as HTMLInputElement;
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
  if (isTouch()) return; // thumbs turn the camera instead
  try {
    void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
  } catch {
    // Some browsers refuse; dragging still turns the camera.
  }
}
canvas.addEventListener('click', () => { if (playing && !asking) captureMouse(); });
/** What a key does the moment it goes down, or a button on a touch screen. */
function press(code: string) {
  pressed.add(code);
  if (code === 'KeyV') look.distance = look.distance > 2.8 ? 2 : 4;
  if (code === 'KeyM' && sfx) touch.sound(!sfx.toggleMute());
}
const touch = createTouch(canvas, turn, keys, press, () => { excuseInput.placeholder = 'Type, or pick one'; });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (e.buttons === 1 && e.target === canvas)) turn(e.movementX, e.movementY);
});
addEventListener('wheel', (e) => { look.distance = Math.max(1.4, Math.min(4.5, look.distance + Math.sign(e.deltaY) * 0.3)); }, { passive: true });
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return; // typing an excuse or a name
  keys.add(e.code);
  if (!e.repeat) press(e.code);
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => view.engine.resize());

// ?seed=123 replays the same night.
const fixedSeed = new URLSearchParams(location.search).get('seed');
const difficulty = () => (el('difficulty') as HTMLSelectElement).value as Difficulty;
const newGame = () => {
  const game = createGame(fixedSeed ? Number(fixedSeed) : Math.floor(Math.random() * 2 ** 31), difficulty());
  game.me.look = myLook;
  return game;
};
let state = newGame();
let mic: Mic | null = null;
let playing = false;
let stride = 0;
let snoreIn = 2;
let heartIn = 0;
const far = { owl: 12, dogs: 25, bell: 40, tomcat: 55, distantCarol: 75 }; // seconds until each far-off sound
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
  const name = { ...FAMILY_NAMES, cousin: !speaker || speaker === state.me ? 'You' : speaker.name }[who];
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
  sfx?.indoors(isCovered(ears));
  for (const name of Object.keys(far) as (keyof typeof far)[]) {
    far[name] -= dt;
    if (far[name] <= 0) {
      sfx?.play(name, 0.7, Math.random() * 1.6 - 0.8);
      far[name] = { owl: 30 + Math.random() * 40, dogs: 50 + Math.random() * 50, bell: 60 + Math.random() * 40, tomcat: 60 + Math.random() * 60, distantCarol: 90 + Math.random() * 90 }[name];
    }
  }
  sfx?.fan(powerOn(state));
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
  if (!isTouch()) excuseInput.focus(); // a phone's keyboard would cover the answers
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
  if (state.over.win) playOutro(state); else showEnd(state);
}

let diaryCache: { game: Game; promise: Promise<{ diary: string; audioUrl?: string }> } | null = null;
const QUIET_DIARY = 'Appachan wrote only one line this year: “The cake is gone. Good. Let them eat.”';

/** Appachan's diary for this night: the host asks the server (or makes one up); guests wait for the host's copy. */
function diaryOf(game: Game) {
  if (diaryCache?.game === game) return diaryCache.promise;
  const promise = mirror
    ? new Promise<{ diary: string; audioUrl?: string }>((resolve) => {
      const started = performance.now();
      const timer = setInterval(() => {
        if (hostDiary || performance.now() - started > 12_000) { clearInterval(timer); resolve({ diary: hostDiary || QUIET_DIARY }); }
      }, 200);
    })
    : fetchDiary({
      names: game.cousins.map((c) => (c === game.me ? myName() || 'The little cousin' : c.name)), result: game.over!.win ? 'win' : 'lose', score: scoreOf(game),
      seconds: Math.round(game.time), events: game.log,
    }).then((made) => { room?.send(JSON.stringify({ type: 'diary', text: made.diary })); return made; });
  diaryCache = { game, promise };
  return promise;
}

async function showDiary(game: Game) {
  el('diary').hidden = false;
  el('diary-text').textContent = 'Appachan is writing…';
  el('read-diary').hidden = true;
  const { diary, audioUrl } = await diaryOf(game);
  if (game !== state) return; // a new round has started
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
const nameInput = el('name') as HTMLInputElement;
const codeInput = el('code') as HTMLInputElement;
const myName = () => nameInput.value.trim().slice(0, 20);
let room: Room | null = null;
let mirror: ReturnType<typeof createMirror> | null = null; // guests only
let hostDiary = '';                                         // guests only
let lobby: string[] = [];                                   // everyone in the room by name, the host first
let lobbyAgain: ReturnType<typeof setTimeout> | undefined;
let night = 0;
let tick = 0;
let sendIn = 0;
let outbox: Cue[] = [];
const guests = new Map<string, { name: string; input: (GuestInput & { seq: number }) | null; heard: number }>();
let once = { interact: false, throw: false }; // a guest's key presses since the last message

/** Tells the other cousins how this one looks: a guest tells the host, and the host tells everybody. */
function shareLook() {
  if (!room) return;
  if (room.host) { looks.set('host', myLook); broadcastLooks(); } else room.tell({ type: 'look', look: myLook });
}

function broadcastLooks() {
  if (room?.host) room.send(JSON.stringify({ type: 'looks', looks: Object.fromEntries(looks) }));
}

/** Keeps everyone's list of who is here up to date. Sent twice, as the relay can take two seconds to notice a new guest. */
function shareLobby() {
  if (!room?.host) return;
  lobby = [myName(), ...[...guests.values()].map((g) => g.name)];
  const tell = () => {
    if (!room?.host) return;
    room.send(JSON.stringify({ type: 'lobby', names: lobby }));
    shareLook();
  };
  tell();
  clearTimeout(lobbyAgain);
  lobbyAgain = setTimeout(tell, 2500);
  showRoom();
}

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
  if (input.toggleLamp && mirror) me.lamp = !me.lamp; // the host's own toggle happens in the step
  const moving = isActiveCousin(me) && walkCousin(me, input, dt);
  once = { interact: once.interact || input.interact, throw: once.throw || !!input.throw };
  if ((sendIn -= dt) > 0) return;
  sendIn = CONFIG.net.sendEvery;
  room!.tell({
    type: 'input', seq: ++tick, pos: me.pos, facing: me.facing, moving, sneak: input.sneak, voice: input.voice, aim: input.aim ?? me.facing, warp: me.warp, lamp: me.lamp, ...once,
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
    if (m.type === 'looks' && m.looks && typeof m.looks === 'object') {
      for (const [id, value] of Object.entries(m.looks)) looks.set(id, cleanLook(value));
      return;
    }
    if (m.type === 'lobby' && Array.isArray(m.names)) {
      lobby = m.names.slice(0, MAX_COUSINS).map((n) => String(n).slice(0, 20));
      showRoom();
      return;
    }
    if (m.type === 'intro') {
      // The host pressed start: watch the story with everyone, then the night begins.
      if (film?.kind === 'outro') hideFilm();
      if (!film && (!playing || state.over)) playIntro();
      return;
    }
    if (m.type !== 'snapshot') return;
    const game = mirror!.apply(m as unknown as Parameters<NonNullable<typeof mirror>['apply']>[0]);
    if (game !== state && !game.over) begin(game);
    return;
  }
  if (m.from === undefined) { // from the relay itself
    const id = String(m.id);
    if (m.type === 'arrived') {
      guests.set(id, { name: String(m.name), input: null, heard: 0 });
      if (playing) addCousin(state, id, String(m.name));
    } else if (m.type === 'left') {
      guests.delete(id);
      looks.delete(id);
      removeCousin(state, id);
    }
    return shareLobby();
  }
  const guest = guests.get(m.from);
  if (!guest) return;
  if (m.type === 'look') {
    looks.set(m.from, cleanLook(m.look));
    broadcastLooks();
  } else if (m.type === 'answer') {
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

/** Draws the waiting room. */
function showRoom() {
  if (!room) return;
  const host = lobby[0] ?? 'the host';
  const line = (text: string, className = '') => Object.assign(document.createElement('li'), { textContent: text, className });
  el('room-code').textContent = room.code;
  el('count').textContent = lobby.length ? `${lobby.length} of ${MAX_COUSINS} players here` : 'You are in';
  el('players').replaceChildren(...lobby.map((name, i) => {
    const li = line(name);
    if (i === 0) li.append(Object.assign(document.createElement('span'), { textContent: 'Host' }));
    return li;
  }));
  if (lobby.length && lobby.length < MAX_COUSINS) el('players').append(line('Waiting for more to join…', 'free'));
  el('night-row').hidden = !room.host;
  el('start').hidden = !room.host;
  el('start').textContent = lobby.length > 1 ? `Start game for ${lobby.length}` : 'Start game';
  el('waiting').textContent = room.host ? '' : `The game starts for everyone when ${host} presses start.`;
  el('end-note').textContent = room.host ? '' : `Waiting for ${host} to start another night.`;
}

function leaveRoom(note: string) {
  const wasHost = room?.host;
  clearTimeout(lobbyAgain);
  room = null;
  mirror = null;
  lobby = [];
  looks.clear();
  for (const id of guests.keys()) removeCousin(state, id);
  guests.clear();
  el('night-row').hidden = false;
  if (wasHost && (playing || film)) {
    state.say(note); // the host can finish the night alone
    return;
  }
  if (film) hideFilm();
  playing = false;
  closeExcuse();
  document.exitPointerLock();
  el('hud').hidden = true;
  el('overlay').hidden = false;
  state = newGame();
  go('multi', note);
}

let connecting = false;
/** Hosting and joining need a name first, and joining needs a code too. */
function checkNames() {
  (el('host') as HTMLButtonElement).disabled = connecting || !myName();
  (el('join') as HTMLButtonElement).disabled = connecting || !myName() || !(codeFor('appachan', codeInput.value) || readCode(codeInput.value));
  el('name-hint').hidden = !!myName();
}
nameInput.addEventListener('input', checkNames);
codeInput.addEventListener('input', checkNames);

async function enterRoom(code?: string) {
  if (connecting || !myName()) return;
  try { localStorage.setItem('appachan.name', myName()); } catch { /* private mode: fine */ }
  sound(); // this click is what lets the browser play sound later, when the host starts
  connecting = true;
  checkNames();
  el('note').textContent = code ? 'Joining the room…' : 'Opening a room…';
  try {
    room = await openRoom(myName(), code, onMessage, () => leaveRoom('The connection to the game server was lost.'));
    mirror = room.host ? null : createMirror(room.id);
    tick = 0;
    lobby = room.host ? [myName()] : [];
    go('lobby');
    shareLook();
    showRoom();
    void useMicrophone((line) => { el('mic-note').textContent = line; });
  } catch (error) {
    el('note').textContent = (error as Error).message;
  }
  connecting = false;
  checkNames();
}
el('host').addEventListener('click', () => void enterRoom());
el('join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!isElsewhere('appachan', codeInput.value, myName())) void enterRoom(codeFor('appachan', codeInput.value) ?? undefined);
});
el('start').addEventListener('click', () => start());
el('leave').addEventListener('click', () => {
  room?.close();
  leaveRoom('');
});
el('invite').addEventListener('click', () => {
  const link = `${location.origin}${location.pathname}?join=${room?.code}`;
  navigator.clipboard.writeText(link).then(() => {
    el('invite').textContent = 'Link copied';
    setTimeout(() => { el('invite').textContent = 'Copy the invite link'; }, 2500);
  }, () => { el('note').textContent = link; });
});

/** What the keys and the microphone say right now. */
function readControls(): Input {
  const { dx, dy } = steer(
    look.yaw,
    axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + touch.stick.forward,
    axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + touch.stick.strafe,
  );
  let voice = mic?.level() ?? 0;
  // Do not let the game's own speakers wake the house.
  if (sfx?.speaking() && voice < 0.6) voice = 0;
  return {
    dx, dy,
    sneak: keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.stick.sneak,
    interact: pressed.has('KeyE'),
    throw: pressed.has('KeyF'),
    toggleLamp: pressed.has('KeyL'),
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
  el(`row-${id}`).classList.toggle('calm', value < 0.02 && text === 'asleep');
}

function drawHud() {
  el('noise').style.width = `${state.me.loudness * 100}%`;
  for (const id of ['appachan', 'ammachi', 'uncle', 'aunty'] as const) {
    const adult = state.adults.find((a) => a.id === id);
    el(`row-${id}`).hidden = !adult;
    if (adult) meter(id, adult.wake, ADULT_TEXT[adult.state]);
  }
  meter('kuttan', state.dog.wake, state.dog.barking > 0 ? 'BARKING!' : state.dog.wake > 0.35 ? 'ears up' : 'asleep');
  const cake = smell(state, watched());
  el('smell').style.width = `${cake * 100}%`;
  el('smell').closest('.meter')!.classList.toggle('calm', cake < 0.02);

  // Midnight to 5 am, squeezed into one round.
  const minutes = Math.floor((state.time / CONFIG.round.seconds) * 300);
  el('clock').textContent = `${Math.floor(minutes / 60) || 12}:${String(minutes % 60).padStart(2, '0')} am`;
  const { me } = state;
  const eyes = watched();
  const thief = carrier(state);
  const goal = eyes !== me ? `You are in bed. Watching ${eyes.name}`
    : thief === me ? 'Run back to the gate with the cake'
    : thief ? `${thief.name} has the cake. Help them reach the gate`
    : state.hasKey ? 'You have the key. Find the plum cake' : 'Find the key and the plum cake';
  el('goal').textContent = `${levelOf(eyes.pos) ? 'First floor' : 'Ground floor'} · ${goal}`;
  el('chappals').textContent = String(me.chappals);
  const items = [me.oil && `oil can ×${me.oil}`, me.bone && `bone ×${me.bone}`, state.snacks && `snacks eaten ${state.snacks}`].filter(Boolean);
  el('items').textContent = items.length ? `Carrying: ${items.join(' · ')}` : '';
  el('cousins').textContent = state.cousins.filter((c) => c !== me)
    .map((c) => `${c.name}: ${c.out ? 'in bed' : c.questioning ? 'caught!' : c.hasCake ? 'has the cake' : c.hiding ? 'hiding' : levelOf(c.pos) ? 'upstairs' : 'downstairs'}`).join(' · ');

  const choice = choiceAt(state, me);
  el('prompt').textContent = choice ? `E: ${choice.label}` : '';
  touch.use(choice?.label ?? '', me.chappals);
  const left = Math.ceil(CONFIG.breath.seconds - me.breath);
  el('toast').textContent = me.holding ? (me.snoring > 0 ? 'Keep snoring…' : left > 0 ? `Hold your breath… ${left} (or snore softly)` : 'Hold your breath…') : state.messageLeft > 0 ? state.message : '';
}

function showEnd(game: Game) {
  const over = game.over!;
  go('end');
  el('title').textContent = over.win ? (game.cousins.length > 1 ? 'The cousins got the cake!' : 'You got the cake!') : 'Caught out';
  el('message').textContent = over.win ? `${over.reason} ${'★'.repeat(over.stars)}${'☆'.repeat(3 - over.stars)} ${scoreOf(game)} points` : over.reason;
  el('again').hidden = mirror !== null; // only the host starts another night
  el('menu').textContent = room ? 'Back to the room' : 'Back to the menu';
  el('end-note').textContent = '';
  el('overlay').hidden = false;
  showRoom();
  void showDiary(game);
}
el('again').addEventListener('click', () => start());
let sure: ReturnType<typeof setTimeout> | undefined;
el('touch-leave').addEventListener('click', () => {
  if (sure) { location.assign(location.pathname); return; }
  el('touch-leave').textContent = 'Leave the night?';
  sure = setTimeout(() => { sure = undefined; el('touch-leave').textContent = 'Leave'; }, 3000);
});
el('menu').addEventListener('click', () => {
  state = newGame(); // the cousin back at the gate; a guest gets the real next night from the host
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  go(room ? 'lobby' : 'home');
  showRoom();
});

// ----- The films: the story before the first night, and the happy ending after a win -----
interface Film { kind: 'intro' | 'outro'; time: number; heard: number; diaryAt: number; doneAt: number }
let film: Film | null = null;
let introSeen = false;
let filmDiary: { diary: string; audioUrl?: string } | null = null;
let diaryVoice: HTMLAudioElement | null = null;

function showFilm(kind: Film['kind']) {
  keys.clear();
  document.exitPointerLock();
  el('overlay').hidden = true;
  el('hud').hidden = true;
  el('film').hidden = false;
  el('film-diary').hidden = true;
  el('film-caption').textContent = '';
  el('film-small').textContent = '';
  sfx?.film(true, kind);
  film = { kind, time: 0, heard: -1, diaryAt: -1, doneAt: -1 };
}

function hideFilm() {
  film = null;
  el('film').hidden = true;
  el('film-diary').hidden = true;
  sfx?.film(false);
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  diaryVoice?.pause();
  diaryVoice = null;
}

function playIntro() {
  if (!mirror) state = newGame();
  showFilm('intro');
}

function endIntro() {
  hideFilm();
  introSeen = true;
  el('overlay').hidden = false;
  start(true);
}

function playOutro(game: Game) {
  filmDiary = null;
  showFilm('outro');
  void diaryOf(game).then((made) => { if (film?.kind === 'outro') filmDiary = made; });
}

function endOutro() {
  hideFilm();
  showEnd(state);
}

function skipFilm() {
  if (!film) return;
  if (film.kind === 'intro') endIntro(); else endOutro();
}
el('film-skip').addEventListener('click', skipFilm);
addEventListener('keydown', (e) => { if (film && (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) skipFilm(); });

/** Advances the film and returns the camera for this frame. */
function tickFilm(dt: number) {
  if (!film) return null;
  film.time += dt;
  const now = introAt(film.time, film.kind === 'intro' ? INTRO : OUTRO);
  if (!now) { skipFilm(); return null; }
  const diary = now.scene.mode === 'diary';
  if (film.heard !== now.index) {
    film.heard = now.index;
    if (now.scene.sound) sfx?.play(now.scene.sound, 0.6);
    el('film-caption').textContent = diary ? '' : now.scene.caption;
    el('film-small').textContent = diary ? '' : now.scene.small ?? '';
    el('film-diary').hidden = !diary;
  }
  el('film-text').style.opacity = diary ? '0' : String(now.fade);
  if (diary) {
    if (!filmDiary && now.local > 9) filmDiary = { diary: QUIET_DIARY };
    const text = filmDiary?.diary ?? '';
    if (filmDiary && film.diaryAt < 0) {
      film.diaryAt = now.local;
      if (filmDiary.audioUrl) { diaryVoice = new Audio(filmDiary.audioUrl); void diaryVoice.play().catch(() => {}); }
      else sfx?.say(text, 0.5, 1);
    }
    // Written out as if by hand, finishing in about twenty seconds however long it is.
    const speed = Math.max(15, text.length / 20);
    const shown = film.diaryAt < 0 ? 0 : Math.floor((now.local - film.diaryAt) * speed);
    el('film-diary-text').textContent = film.diaryAt < 0 ? 'Appachan is writing…' : text.slice(0, shown) + (shown < text.length ? '▍' : '');
    if (film.diaryAt >= 0 && shown >= text.length && film.doneAt < 0) film.doneAt = film.time;
    if (film.doneAt >= 0 && film.time - film.doneAt > 4) { skipFilm(); return null; }
  }
  if (film.kind === 'intro' && Math.random() < dt * 0.6) sfx?.play('cricket', 0.5);
  return now.shot;
}

/** Starts a night. In a room only the host does this, and everyone sees the story first. */
function start(afterIntro = false) {
  void fillScreen(innerWidth > innerHeight);
  // The story plays once for someone alone, and every night in a room: the host tells everyone to watch.
  if (!afterIntro && !mirror && (room || !introSeen)) {
    if (room) room.send(JSON.stringify({ type: 'intro' }));
    return playIntro();
  }
  if (mirror) { // a guest whose story ended first
    go('lobby');
    showRoom();
    el('waiting').textContent = 'The night is about to begin…';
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
  if (film) hideFilm();
  state = game;
  state.me.look = myLook;
  hostDiary = '';
  diaryCache = null;
  shareLook();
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

/** Asks for the microphone and measures how quiet the room is. The game works without one. */
async function useMicrophone(say: (line: string) => void) {
  if (!mic) {
    say('Allow the microphone, then stay quiet for 3 seconds while we listen to your room…');
    try {
      mic = await startMic();
    } catch (error) {
      console.warn('Microphone unavailable', error);
      return say(`No microphone, so hold ${isTouch() ? 'the Noise button' : 'N'} to make noise instead.`);
    }
  }
  say('Your microphone is on and will be your noise meter. Only a spoken excuse, if you are caught, may leave this device to be judged.');
}
el('useMic').addEventListener('click', async () => {
  sound();
  const buttons = ['useMic', 'useKeys'].map((id) => el(id) as HTMLButtonElement);
  buttons.forEach((b) => { b.disabled = true; });
  await useMicrophone((line) => { el('note').textContent = line; });
  buttons.forEach((b) => { b.disabled = false; });
  if (mic && screen === 'solo') start();
});
el('useKeys').addEventListener('click', () => {
  sound();
  start();
});

let spectated = { id: '', pos: { x: 0, y: 0 }, facing: 0 }; // the cousin being watched, eased between the host's updates

function draw(dt: number, shot?: Parameters<typeof view.render>[3]) {
  const eyes = watched();
  for (const c of state.cousins) c.look = c.id === state.me.id ? myLook : looks.get(c.id);
  let seen: Game = state;
  if (eyes !== state.me) {
    if (spectated.id !== eyes.id) spectated = { id: eyes.id, pos: { ...eyes.pos }, facing: eyes.facing };
    ease(spectated, eyes, dt * 0.6); // positions arrive in steps; glide through them
    seen = { ...state, me: { ...eyes, pos: spectated.pos, facing: spectated.facing } };
  } else spectated.id = '';
  view.render(seen, dt, look, shot);
  drawMap(seen, look.yaw);
  el('map').style.visibility = film || shot ? 'hidden' : '';
}

if (!hasRooms) {
  (el('go-multi') as HTMLButtonElement).disabled = true;
  el('go-multi').querySelector('small')!.textContent = 'Not switched on for this site yet';
}
try { nameInput.value = localStorage.getItem('appachan.name') ?? ''; } catch { /* private mode: fine */ }
// Changing the graphics reloads the page; come back to the same screen.
const screenBefore = sessionStorage.getItem('appachan.screen');
sessionStorage.removeItem('appachan.screen');
go(screenBefore === 'solo' || (screenBefore === 'multi' && hasRooms) ? screenBefore : 'home');
// Invite links bring players here with ?join=CODE, and they give their name first. The landing page has already asked for it.
const sent = sentHere('appachan');
const joinCode = codeFor('appachan', sent?.code ?? new URLSearchParams(location.search).get('join') ?? '');
if (hasRooms && joinCode) {
  go('multi');
  codeInput.value = joinCode;
  if (sent) nameInput.value = sent.name;
  (myName() ? el('join') : nameInput).focus();
  if (sent) {
    for (const first of ['pointerdown', 'keydown']) addEventListener(first, sound, { once: true }); // some browsers stay silent until a click on this page
    void enterRoom(joinCode);
  }
}
checkNames();
//@@
const tilt = createTilt();
view.engine.runRenderLoop(() => {
  // Cap the step so a background tab cannot teleport anyone through a wall.
  const dt = Math.min(view.engine.getDeltaTime() / 1000, 0.05);
  // While the phone is being turned, the night waits. With others in the room it cannot, but nothing needs drawing.
  const tilting = tilt();
  if (tilting && (!room || (!playing && !film))) { touch.show(''); return; }
  let shot: Parameters<typeof draw>[1] = tickFilm(dt) ?? undefined;
  if (playing) update(dt);
  else if (!film && !state.over && !el('overlay').hidden) {
    state.me.facing += dt * 0.5; // the title screen turns the cousin slowly in the candle light
    shot = showcaseShot(state.me.pos, innerWidth <= 760 && innerHeight > innerWidth);
  }
  draw(dt, shot);
  touch.show(tilting || !playing || asking ? '' : state.me.out ? 'watch' : 'all');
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
