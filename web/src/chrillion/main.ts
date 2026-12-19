import type { DoneMessage, PartyState } from '../../shared/protocol';
import { METRES_PER_POINT, QUESTIONS, ROUNDS, type Question, type Verdict, dailySeed, pick } from '../../shared/questions';
import { judge } from './judge';
import { Party } from './party';
import { type Incoming, type Room, hasRooms, openRoom } from './room';
import { PAPERS, drawSky, placeAt } from './sky';

const SECONDS = 25;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('sky');
const ctx = canvas.getContext('2d')!;
const input = $<HTMLInputElement>('answer');
const send = $<HTMLButtonElement>('send');
const skip = $<HTMLButtonElement>('skip');
const bar = $('timer').firstElementChild as HTMLElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const PRAISE: Record<number, string> = { 10: 'Everyone says that', 25: 'Good one', 45: 'Not many say that', 70: 'Rare!', 100: 'Star-bright!' };
const SQUARE: Record<number, string> = { 0: '⬛', 10: '🟥', 25: '🟧', 45: '🟨', 70: '🟩', 100: '🌟' };

let questions: Question[] = [];
let results: (Verdict | null)[] = []; // by round; null: nothing found in time
let round = 0;
let turn = 0; // changes with every question, so a slow verdict cannot land on the next one
let daily = true;
let left = 0;
let running = false; // the clock stops while an answer is being judged
let height = 0;

// Playing together. The host also has the party, which makes the rules.
let room: Room | null = null;
let party: Party | null = null;
let state: PartyState | null = null;
let asked = ''; // the last shared question this player was shown
const friendHeights = new Map<string, number>();

const metres = (n: number) => `${Math.round(n).toLocaleString('en')} m`;
const goal = () => results.reduce((sum, r) => sum + (r?.points ?? 0), 0) * METRES_PER_POINT;
const listed = new Intl.ListFormat('en');

function show(id: 'start' | 'join' | 'lobby' | 'ask' | 'reveal' | 'end') {
  for (const other of ['start', 'join', 'lobby', 'ask', 'reveal', 'end']) $(other).hidden = other !== id;
  $('hud').hidden = !['ask', 'reveal', 'end'].includes(id);
}
function fill(list: HTMLElement, rows: [string, string][]) {
  list.replaceChildren(...rows.map(([text, value]) => {
    const [item, name, points] = ['li', 'span', 'b'].map((tag) => document.createElement(tag));
    name.textContent = text;
    points.textContent = value;
    item.append(name, points);
    return item;
  }));
}

function start() {
  questions = pick(daily ? dailySeed() : Math.floor(Math.random() * 2 ** 32));
  results = [];
  height = 0;
  ask(0);
}

function ask(next: number) {
  round = next;
  turn++;
  $('round').textContent = `${round + 1} of ${ROUNDS}`;
  $('prompt').textContent = questions[round].prompt;
  $('hint').textContent = '';
  input.value = '';
  send.disabled = skip.disabled = false;
  left = SECONDS;
  running = true;
  show('ask');
  input.focus();
}

async function answer() {
  const text = input.value.trim();
  if (!running || !text) return;
  running = false;
  send.disabled = skip.disabled = true;
  const mine = turn;
  const verdict = await judge(questions[round], text);
  if (turn !== mine) return; // the others moved on meanwhile
  send.disabled = skip.disabled = false;
  if (verdict.valid) return decide(verdict);
  $('hint').textContent = `“${text}” doesn't count. Try another.`;
  running = true;
  input.select();
  input.focus();
}

/** This player is finished with the question. */
function decide(verdict: Verdict | null) {
  reveal(verdict);
  if (!room) return;
  const { game } = state!;
  if (party) party.answer(room.id, game, round, verdict);
  else room.send({ type: 'done', game, round, verdict } satisfies DoneMessage);
}

function reveal(verdict: Verdict | null) {
  running = false;
  turn++;
  results[round] = verdict;
  $('verdict').textContent = verdict ? PRAISE[verdict.points] ?? 'Good one' : 'Your star stays put';
  $('detail').textContent = verdict
    ? `“${verdict.name}” lifts you ${metres(verdict.points * METRES_PER_POINT)}.${verdict.share === undefined ? '' : ` ${percent(verdict.share)} of players said it.`}`
    : 'No answer this time.';
  $('scores').hidden = true;
  $('next').hidden = Boolean(room);
  $('next').textContent = round + 1 < ROUNDS ? 'Next question' : room ? 'See who flew highest' : 'See how high you got';
  $('others').textContent = room ? 'Waiting for the others.' : rareAnswers();
  show('reveal');
  $('next').focus();
}

function rareAnswers() {
  const rare = questions[round].answers[100].map((entry) => entry.split('|')[0]).filter((name) => name !== results[round]?.name);
  return `Rare answers: ${rare.sort(() => Math.random() - 0.5).slice(0, 3).join(', ')}`;
}

const percent = (share: number) => (share < 0.01 ? 'Under 1%' : `${Math.round(share * 100)}%`);

function finish() {
  $('final').textContent = `Your star reached ${metres(goal())}`;
  $('round').textContent = '';
  $('copied').textContent = '';
  fill($('list'), questions.map((question, i) => [
    `${question.prompt.replace(/^Name (an? )?/, '').replace(/^./, (s) => s.toUpperCase())}: ${results[i]?.name ?? 'no answer'}`,
    metres((results[i]?.points ?? 0) * METRES_PER_POINT),
  ]));
  $('again').hidden = Boolean(room && !party);
  $('leaveEnd').hidden = !room;
  show('end');
  $('again').focus();
}

// ---- Playing together

const ranked = () => [...state!.players].sort((a, b) => b.points - a.points);
const hostName = () => state!.players[0].name;

function onState(next: PartyState) {
  if (state && next.step <= state.step) return;
  const newGame = next.game !== state?.game;
  state = next;
  const me = state.players.find((p) => p.id === room?.id);
  if (!me) return;
  const key = `${state.game}:${state.round}`;

  if (state.phase === 'ask' && key !== asked && !me.done) {
    const question = QUESTIONS.find((q) => q.id === state!.question);
    if (!question) return leave('Your game is out of date. Reload the page and join again.');
    if (newGame || !asked.startsWith(`${state.game}:`)) { results = []; questions = []; height = 0; friendHeights.clear(); }
    asked = key;
    questions[state.round] = question;
    return ask(state.round);
  }
  if (state.phase === 'lobby' || key !== asked) return lobby(); // not started, or this player arrived halfway
  if (state.phase === 'ask' && me.done) {
    $('others').textContent = `Waiting for ${listed.format(state.players.filter((p) => !p.done).map((p) => p.name))}.`;
  }
  if (state.phase === 'reveal') {
    if (running || !$('ask').hidden) reveal(me.last ?? null); // out of time
    results[round] = me.last ?? null;
    fill($('scores'), ranked().map((p) => [`${p.name}: ${p.last?.name ?? 'no answer'}`, metres(p.points * METRES_PER_POINT)]));
    $('scores').hidden = false;
    $('next').hidden = !party;
    $('others').textContent = party ? rareAnswers() : `${rareAnswers()}. ${hostName()} starts the next question.`;
    if (party) $('next').focus();
  }
  if (state.phase === 'end') {
    finish();
    const [first] = ranked();
    const top = ranked().filter((p) => p.points === first.points);
    $('final').textContent = top.length > 1 ? `${listed.format(top.map((p) => p.name))} tie for the top` : `${first.name} flew highest`;
    fill($('list'), ranked().map((p) => [p.name, metres(p.points * METRES_PER_POINT)]));
    if (!party) $('copied').textContent = `${hostName()} can start another game.`;
  }
}

function lobby() {
  const { players, phase } = state!;
  $('roomCode').textContent = `Room ${room!.code}`;
  $('players').replaceChildren(...players.map((p) => {
    const item = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.background = p.id === room!.id ? PAPERS[0][1] : PAPERS[1 + others().indexOf(p)][1];
    item.append(dot, p.id === room!.id ? `${p.name} (you)` : p.name);
    return item;
  }));
  $('begin').hidden = !party;
  $<HTMLButtonElement>('begin').disabled = players.length < 2;
  $('lobbyHint').textContent = phase !== 'lobby' ? 'A game is on. You join at the next question.'
    : !party ? `${hostName()} will start the game.`
    : players.length < 2 ? 'Send your friends the code. You need at least one.' : 'Start when everyone is here.';
  show('lobby');
}
const others = () => state?.players.filter((p) => p.id !== room?.id) ?? [];

function onMessage(m: Incoming) {
  if (party) {
    if (m.type === 'arrived') party.arrive(String(m.id), String(m.name));
    else if (m.type === 'left') party.leave(String(m.id));
    else if (m.type === 'done' && m.from) party.answer(m.from, m.game, m.round, m.verdict);
  } else if (m.type === 'state' && Array.isArray(m.players)) onState(m as unknown as PartyState);
  else if (m.type === 'closed') leave('The host left, so the room has closed.');
}

async function enter() {
  const name = $<HTMLInputElement>('name').value.trim();
  const code = $<HTMLInputElement>('code').value.trim().toUpperCase();
  if (!name) return;
  const button = $<HTMLButtonElement>('enter');
  button.disabled = true;
  $('refused').textContent = '';
  try {
    room = await openRoom(name, code || undefined, onMessage, () => leave('The connection was lost.'));
    asked = '';
    if (room.host) {
      const { send: tell } = room;
      party = new Party(room.id, name, (next) => { tell(next); onState(next); });
      onState(party.state);
    }
  } catch (error) {
    $('refused').textContent = (error as Error).message;
  }
  button.disabled = false;
}

function leave(why = '') {
  room?.close();
  party?.stop();
  room = party = state = null;
  running = false;
  turn++;
  results = [];
  height = 0;
  daily = true;
  $('leaveEnd').hidden = true;
  $('again').hidden = false;
  $('notice').textContent = why;
  show('start');
}

function askCode(code = '') {
  $<HTMLInputElement>('code').value = code;
  $('enter').textContent = code ? 'Join the room' : 'Make a room';
  $('refused').textContent = '';
  show('join');
  $('name').focus();
}

async function invite() {
  const link = `${location.origin}${location.pathname}?room=${room!.code}`;
  try {
    await navigator.clipboard.writeText(link);
    $('lobbyHint').textContent = 'Link copied. Send it to your friends.';
  } catch {
    $('lobbyHint').textContent = link; // clipboard blocked: let them select it
  }
}

// ---- Sharing

const squares = () => Array.from({ length: ROUNDS }, (_, i) => SQUARE[results[i]?.points ?? 0] ?? '🟨').join('');
const heading = () => (daily && !room ? `KrisKrill ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' })}` : 'KrisKrill');

async function copy() {
  const text = `${heading()}\n${squares()}\nMy star reached ${metres(goal())}: ${placeAt(goal()).toLowerCase()}\n${location.origin}${location.pathname}`;
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = 'Copied. Paste it to your friends.';
  } catch {
    $('copied').textContent = text; // clipboard blocked: let them select it
  }
}

function save() {
  const card = document.createElement('canvas');
  [card.width, card.height] = [1080, 1350];
  const c = card.getContext('2d')!;
  drawSky(c, card.width, card.height, goal(), performance.now() / 1000);
  const shade = c.createLinearGradient(0, 700, 0, 1350);
  shade.addColorStop(0, '#0b143000'); shade.addColorStop(0.5, '#0b1430d0');
  c.fillStyle = shade; c.fillRect(0, 700, 1080, 650);
  c.textAlign = 'center';
  const line = (text: string, y: number, font: string, colour = '#fff') => { c.font = font; c.fillStyle = colour; c.fillText(text, 540, y); };
  line(metres(goal()), 1010, 'bold 150px "Trebuchet MS", sans-serif', '#ffd35a');
  line(placeAt(goal()), 1080, '44px "Trebuchet MS", sans-serif');
  line(squares(), 1180, '66px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif');
  line(heading(), 1280, 'bold 44px Georgia, serif');
  const link = document.createElement('a');
  link.download = 'kriskrill.png';
  link.href = card.toDataURL('image/png');
  link.click();
}

$('play').onclick = start;
$('form').onsubmit = (event) => { event.preventDefault(); void answer(); };
skip.onclick = () => decide(null);
$('next').onclick = () => (party ? party.next() : round + 1 < ROUNDS ? ask(round + 1) : finish());
$('again').onclick = () => { if (party) return party.start(); daily = false; start(); };
$('friends').hidden = !hasRooms;
$('friends').onclick = () => askCode();
$('joinForm').onsubmit = (event) => { event.preventDefault(); void enter(); };
$('code').oninput = () => { $('enter').textContent = $<HTMLInputElement>('code').value ? 'Join the room' : 'Make a room'; };
$('back').onclick = $('leaveLobby').onclick = $('leaveEnd').onclick = () => leave();
$('begin').onclick = () => party!.start();
$('invite').onclick = invite;
const invited = new URLSearchParams(location.search).get('room');
if (invited && hasRooms) askCode(invited.slice(0, 4).toUpperCase());
$('copy').onclick = copy;
$('save').onclick = save;

function resize() {
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    left -= dt;
    bar.style.transform = `scaleX(${Math.max(0, left / SECONDS)})`;
    $('timer').classList.toggle('low', left < 6);
    if (left <= 0) decide(null);
  }
  const rest = goal() - height;
  height = still.matches || Math.abs(rest) < 1.5 ? goal() : height + rest * (1 - Math.exp(-dt * 1.7));
  $('height').textContent = metres(height);
  $('place').textContent = placeAt(height);
  const friends = $('hud').hidden ? [] : others().map((p) => {
    const was = friendHeights.get(p.id) ?? 0;
    const now = still.matches ? p.points * METRES_PER_POINT : was + (p.points * METRES_PER_POINT - was) * (1 - Math.exp(-dt * 1.7));
    friendHeights.set(p.id, now);
    return { name: p.name, height: now };
  });
  drawSky(ctx, canvas.width, canvas.height, height, now / 1000, rest, still.matches, friends);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
