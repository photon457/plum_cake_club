// Chrillion: the screens, the clock and the climb. The rules of a party are in party.ts, the scenery in climb.ts.
import { type BackMessage, type DoneMessage, HOST_AWAY, type PartyState, type Player, type Result } from '../../../shared/chrillion/protocol';
import { METRES_PER_POINT, QUESTIONS, ROUNDS, type Question, type Verdict, climbNumber, daily, pick } from '../../../shared/chrillion/questions';
import { RANKS, gain, rankOf, shareForPoints } from '../../../shared/chrillion/ranks';
import { type Climber, WOOL, artReady, drawClimb, placeAt } from './climb';
import { addClimb, heightOf, readDiary, saveToday, todaysClimb } from './diary';
import { judge } from './judge';
import { Party } from './party';
import { codeFor } from '../../../shared/codes';
import { isElsewhere, sentHere } from '../join';
import { type Incoming, type Room, hasRooms, openRoom } from './room';
import { createVisit } from './santa';
import { createSound } from './sound';

const SECONDS = 25;
const TRIES = 3;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('climb');
const ctx = canvas.getContext('2d')!;
const input = $<HTMLInputElement>('answer');
const send = $<HTMLButtonElement>('send');
const skip = $<HTMLButtonElement>('skip');
const lantern = $<HTMLButtonElement>('lantern');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const sound = createSound();
const visit = createVisit($<HTMLCanvasElement>('visit'), $('greeting'), {
  fly() { sound.quieten(true); sound.sleigh(5); },
  land: sound.land,
  greet: sound.merry,
  leave() { sound.sleigh(2.6); },
  gone() { sound.quieten(screen === 'ask'); },
});

type Screen = 'start' | 'join' | 'lobby' | 'ask' | 'reveal' | 'end';
const SCREENS: Screen[] = ['start', 'join', 'lobby', 'ask', 'reveal', 'end'];
let screen: Screen = 'start';

let questions: Question[] = [];
let results: (Result | null)[] = []; // by round; null: nothing that counts
let round = 0;
let turn = 0; // changes with every question, so a slow verdict cannot land on the next one
let climb = 0; // today's number, or 0 for a free climb or a party
let left = 0;
let tries = 0;
let running = false; // the clock stops while an answer is being judged
let lanternLeft = true, lanternLit = false;
let height = 0;

// Climbing together. The host also has the party, which makes the rules.
let room: Room | null = null;
let party: Party | null = null;
let state: PartyState | null = null;
let asked = ''; // the last shared question this player was shown
let myName = '';
const friendHeights = new Map<string, number>();
const hops = new Map<string, number>(); // whose star is hopping, 1 down to 0

const metres = (n: number) => `${Math.round(n).toLocaleString('en')} m`;
const listed = new Intl.ListFormat('en');
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
const emblem = (id: string) => (id === 'chrillion' ? '/assets/chrillion/summit.webp' : id === 'sleigh' ? '/assets/landing/sleigh.webp' : `/assets/chrillion/${id}.webp`);
const rankIcon = (id: string) => Object.assign(new Image(), { src: emblem(id), alt: '', className: 'icon' });

function show(next: Screen) {
  screen = next;
  visit.stop();
  document.body.dataset.screen = next;
  for (const other of SCREENS) $(other).hidden = other !== next;
  const climbing = ['ask', 'reveal', 'end'].includes(next);
  $('tally').hidden = $('altitude').hidden = !climbing;
  sound.quieten(next === 'ask');
  document.querySelector('main')!.scrollTop = 0;
}

/** Seven places at the top, filled with the ranks you have earned. */
function drawTally() {
  $('tally').replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => {
    const item = el('li');
    if (i < results.length) {
      const rank = rankOf(results[i]?.points ?? 0);
      item.append(rankIcon(rank.id), el('span', rank.name, 'sr-only'));
    } else if (i === round && screen === 'ask') item.className = 'now';
    return item;
  }));
}

// ---- Climbing alone

function startClimb(today: boolean) {
  climb = today ? climbNumber() : 0;
  const saved = today ? todaysClimb(readDiary(), climb) : null;
  questions = today ? daily(climb) : pick(Math.floor(Math.random() * 2 ** 32));
  results = saved?.results ?? [];
  lanternLeft = saved?.lantern ?? true;
  height = 0;
  if (saved?.finished) { round = ROUNDS - 1; return finish(false); }
  ask(results.length);
}

function ask(next: number) {
  round = next;
  turn++;
  tries = TRIES;
  lanternLit = false;
  $('prompt').textContent = questions[round].prompt;
  $('hint').textContent = '';
  input.value = '';
  send.disabled = skip.disabled = false;
  send.textContent = 'Send it up';
  left = SECONDS;
  bulbs(left);
  running = true;
  drawLantern();
  show('ask');
  drawTally();
  sound.question();
  input.focus();
}

function drawLantern() {
  lantern.setAttribute('aria-pressed', String(lanternLit));
  lantern.disabled = !lanternLeft;
  $('lanternText').textContent = !lanternLeft ? 'Your lantern has burnt out.' : lanternLit ? 'Lit. This answer counts double.' : 'Light the lantern to double this answer. You get one for the whole climb.';
}

async function answer() {
  const text = input.value.trim();
  if (!running || !text) return;
  running = false;
  send.disabled = skip.disabled = lantern.disabled = true;
  send.textContent = 'Judging';
  sound.send();
  const mine = turn;
  const verdict = await judge(questions[round], text);
  if (turn !== mine) return; // the others moved on meanwhile
  if (verdict.valid) return decide(verdict);
  sound.wrong();
  if (--tries === 0) return decide(null, verdict.note ?? `“${text}” doesn’t count, and that was your last try.`);
  send.disabled = skip.disabled = false;
  send.textContent = 'Send it up';
  drawLantern();
  $('hint').textContent = `“${text}” doesn’t count. ${verdict.note ?? 'Try another.'} ${tries === 1 ? 'One try left.' : `${tries} tries left.`}`;
  $('form').classList.remove('shake'); void $('form').offsetWidth; $('form').classList.add('shake');
  running = true;
  input.select();
  input.focus();
}

/** This player is finished with the question. */
function decide(verdict: Verdict | null, why = '') {
  const used = lanternLit;
  if (used) lanternLeft = false;
  if (!room) {
    reveal(verdict && { name: verdict.name, points: verdict.points, share: verdict.share, note: verdict.note, same: 1, lantern: used, gained: gain(verdict.points, 1, used) }, why);
    if (climb) saveToday({ climb, results, lantern: lanternLeft });
    return;
  }
  const { game } = state!;
  wait(verdict, why);
  if (party) party.answer(room.id, game, round, verdict, used);
  else room.send({ type: 'done', game, round, verdict, lantern: used } satisfies DoneMessage);
}

/** In a party: your answer is in, but what it is worth depends on what the others say. */
let note = '';
function wait(verdict: Verdict | null, why: string) {
  running = false;
  turn++;
  note = verdict?.note ?? why;
  const rank = rankOf(verdict?.points ?? 0);
  verdictBox(rank.id, verdict ? 'Your answer is in' : rank.name, verdict ? `“${verdict.name}”` : 'No answer this time.', '');
  $('note').textContent = verdict ? '' : why;
  if (verdict) $<HTMLImageElement>('emblem').src = '/assets/landing/seal.webp';
  $('why').textContent = '';
  $('scores').hidden = $('next').hidden = true;
  $('ringReveal').hidden = false;
  $('others').textContent = 'Waiting for the others.';
  show('reveal');
  sound.pop();
}

function verdictBox(rank: string, title: string, said: string, gained: string) {
  const picture = $<HTMLImageElement>('emblem');
  picture.src = emblem(rank);
  $('rank').textContent = title;
  $('said').textContent = said;
  $('gained').textContent = gained;
  const box = picture.parentElement!;
  box.dataset.rank = rank;
  box.classList.remove('drop'); void box.offsetWidth; box.classList.add('drop');
}

function reveal(result: Result | null, why = '') {
  running = false;
  turn++;
  results[round] = result;
  const rank = rankOf(result?.points ?? 0);
  const parts = result ? [
    result.same > 1 ? `${result.same} of you said it, so you share.` : '',
    result.lantern ? 'Your lantern doubled it.' : '',
  ].filter(Boolean) : [];
  verdictBox(rank.id, rank.name, result ? `“${result.name}”` : 'No answer that counts.', result ? `Up ${metres(result.gained * METRES_PER_POINT)}` : 'You stay where you are.');
  $('note').textContent = result ? [parts.join(' '), result.note ?? rank.line].filter(Boolean).join(' ') : why || rank.line;
  $('why').textContent = [result ? howMany(result) : '', couldHave()].filter(Boolean).join(' ');
  $('scores').hidden = true;
  $('next').hidden = Boolean(room);
  $('ringReveal').hidden = !room;
  $('next').textContent = round + 1 < ROUNDS ? 'Next question' : room ? 'See who climbed highest' : 'See how high you got';
  $('others').textContent = '';
  show('reveal');
  drawTally();
  sound.rank(rank.id, result?.gained ?? 0);
  sound.height(heightOf(results));
  $('next').focus({ preventScroll: true });
}

function howMany({ share, points }: Result) {
  if (share !== undefined) return share < 0.01 ? 'Fewer than 1 in 100 players have said it.' : `${Math.round(share * 100)} in 100 players have said it.`;
  const guess = shareForPoints(points) * 100;
  return `We reckon ${guess < 1 ? 'fewer than 1' : `about ${Math.round(guess)}`} in 100 people would say it.`;
}
/** One thing from the top of the list, to make you groan. */
function couldHave() {
  const taken = new Set([results[round]?.name, ...(state?.players.map((p) => p.last?.name) ?? [])]);
  const rare = questions[round].answers[100].map((entry) => entry.split('|')[0]).filter((name) => !taken.has(name));
  return rare.length ? `“${rare[(round * 7 + climb) % rare.length]}” was worth a Chrillion.` : '';
}

/** `live`: the climb has just ended, so Santa comes by. Looking at an old result is quiet. */
function finish(live = true) {
  const top = heightOf(results);
  const { record, diary } = room ? { record: false, diary: readDiary() } : climb && diaryHas(climb) ? { record: false, diary: readDiary() } : addClimb(results, climb);
  if (room) addClimb(results, 0);
  $('final').textContent = metres(top);
  $('reached').textContent = `You reached ${placeAt(top)}.${record ? ' That’s your highest climb yet.' : ''}${climb && diary.streak > 1 ? ` ${diary.streak} days in a row.` : ''}${climb ? ' The next climb opens tomorrow.' : ''}`;
  $('copied').textContent = '';
  $('podium').hidden = true;
  $('list').replaceChildren(...questions.map((question, i) => {
    const item = el('li'), result = results[i] ?? null, rank = rankOf(result?.points ?? 0);
    const words = el('div');
    words.append(el('span', question.prompt, 'soft'), el('b', result ? `${result.name}${result.lantern ? ', doubled' : ''}` : 'No answer'));
    item.append(rankIcon(rank.id), words, el('span', metres((result?.gained ?? 0) * METRES_PER_POINT), 'worth'));
    return item;
  }));
  $('again').hidden = Boolean(room && !party);
  $('again').textContent = room ? 'Climb again' : climb ? 'Take a free climb' : 'Climb again';
  $('home').textContent = room ? 'Leave the room' : 'Back to the start';
  show('end');
  drawTally();
  sound.finish(top);
  $('again').focus({ preventScroll: true });
  if (live) visit.start(...greeting(top));
}
/** What Santa says: who to, and something about the climb. */
function greeting(top: number): [string, string] {
  const names = state?.players.map((p) => p.name) ?? [];
  const to = !names.length ? '' : names.length > 3 ? ', everyone' : `, ${listed.format(names)}`;
  return [`Merry Christmas${to}!`, top >= 7000 ? 'Even my reindeer don’t go that high.' : top >= 2200 ? 'I saw you fly past my sleigh.' : 'Save me a slice of plum cake.'];
}
/** Today's climb goes into the records once, however often its result is opened. */
const diaryHas = (number: number) => readDiary().last === number;

function home(why = '') {
  running = false;
  turn++;
  results = [];
  questions = [];
  height = 0;
  const diary = readDiary(), today = todaysClimb(diary, climbNumber());
  $('play').textContent = today?.finished ? 'See today’s climb' : today ? 'Carry on today’s climb' : 'Start today’s climb';
  $('today').hidden = !today;
  $('today').textContent = !today ? '' : today.finished ? `You climbed ${metres(heightOf(today.results))} today. The next one opens tomorrow.` : `You are ${metres(heightOf(today.results))} up, with ${ROUNDS - today.results.length} to go.`;
  $('records').textContent = diary.climbs ? [`Highest climb: ${metres(diary.best)}.`, diary.streak > 1 ? `${diary.streak} days in a row.` : '', diary.chrillions ? `Chrillions found: ${diary.chrillions}.` : ''].filter(Boolean).join(' ') : '';
  $('notice').textContent = why;
  show('start');
}

// ---- Climbing together

const ranked = () => [...state!.players].sort((a, b) => b.points - a.points);
const hostName = () => state!.players[0].name;
const others = () => state?.players.filter((p) => p.id !== room?.id) ?? [];
const woolOf = (p: Player) => (p.id === room?.id ? WOOL[0] : WOOL[1 + others().findIndex((o) => o.id === p.id)] ?? WOOL[7]);
function person(p: Player) {
  const name = el('span', p.id === room?.id ? `${p.name} (you)` : p.name, 'name');
  const dot = el('i');
  dot.style.background = woolOf(p);
  name.prepend(dot);
  return name;
}

function onState(next: PartyState) {
  if (state && next.step <= state.step) return;
  const before = state;
  state = next;
  const me = state.players.find((p) => p.id === room?.id);
  if (!me) return;
  if (before && state.players.length > before.players.length) sound.pop();
  const key = `${state.game}:${state.round}`;

  if (state.phase === 'ask' && key !== asked && !me.done) {
    const question = QUESTIONS.find((q) => q.id === state!.question);
    if (!question) return leave('Your game is out of date. Reload the page and join again.');
    if (!asked.startsWith(`${state.game}:`)) { results = []; questions = []; height = 0; climb = 0; friendHeights.clear(); }
    for (let i = results.length; i < state.round; i++) results[i] = null; // missed while away
    asked = key;
    lanternLeft = me.lantern;
    questions[state.round] = question;
    return ask(state.round);
  }
  if (state.phase === 'lobby' || key !== asked) return lobby(); // not started, or this player arrived halfway
  if (state.phase === 'ask') {
    const busy = state.players.filter((p) => !p.done);
    if (me.done) $('others').textContent = `Waiting for ${listed.format(busy.map((p) => p.name))}.`;
    else if (busy.length < state.players.length) $('hint').textContent ||= `${listed.format(state.players.filter((p) => p.done).map((p) => p.name))} ${state.players.length - busy.length > 1 ? 'have' : 'has'} answered.`;
  }
  if (state.phase === 'reveal') {
    if (before?.phase !== 'reveal') {
      if (screen === 'ask') note = 'The lights went out.';
      reveal(me.last ? { ...me.last, note: note || undefined } : null, note);
      lanternLeft = me.lantern;
      $('next').focus({ preventScroll: true });
    }
    $('scores').replaceChildren(...ranked().map((p) => {
      const item = el('li');
      const rank = rankOf(p.last?.points ?? 0);
      item.append(person(p), rankIcon(rank.id), el('span', p.last ? `${p.last.name}${p.last.lantern ? ', doubled' : ''}` : 'No answer', 'said'), el('span', metres(p.points * METRES_PER_POINT), 'worth'));
      return item;
    }));
    $('scores').hidden = false;
    $('next').hidden = !party;
    $('others').textContent = party ? '' : `${hostName()} ${round + 1 < ROUNDS ? 'starts the next question' : 'shows who climbed highest'}.`;
  }
  if (state.phase === 'end' && before?.phase !== 'end') {
    finish();
    const order = ranked(), top = order.filter((p) => p.points === order[0].points);
    $('final').textContent = top.length > 1 ? `${listed.format(top.map((p) => p.name))} share the top` : `${top[0].id === room?.id ? 'You' : top[0].name} climbed highest`;
    $('reached').textContent = `${metres(order[0].points * METRES_PER_POINT)} up, at ${placeAt(order[0].points * METRES_PER_POINT)}.`;
    $('podium').replaceChildren(...order.map((p) => { const item = el('li'); item.append(person(p), el('span', metres(p.points * METRES_PER_POINT), 'worth')); return item; }));
    $('podium').hidden = false;
    if (!party) $('copied').textContent = `${hostName()} can start another climb.`;
  }
}

function lobby() {
  const { players, phase } = state!;
  $('roomCode').textContent = room!.code;
  $('players').replaceChildren(...players.map((p) => { const item = el('li'); item.append(person(p)); return item; }));
  $('begin').hidden = !party;
  $<HTMLButtonElement>('begin').disabled = players.length < 2;
  $('lobbyHint').textContent = phase !== 'lobby' ? 'They’re halfway up. You join at the next question.'
    : !party ? `${hostName()} starts the climb when everyone is here.`
    : players.length < 2 ? 'Send your friends the link or the six letters. You need at least one.' : 'Start when everyone is here.';
  if (screen !== 'lobby') show('lobby');
}

function ring() {
  sound.wake();
  if (!room || (hops.get(room.id) ?? 0) > 0.3) return; // one ring at a time
  hop(room.id);
  room.send(party ? { type: 'ring', id: room.id } : { type: 'ring' });
}
function hop(id: string) {
  const k = state?.players.findIndex((p) => p.id === id) ?? -1;
  if (k < 0) return;
  hops.set(id, 1);
  sound.ring(k);
}

function onMessage(m: Incoming) {
  if (party) {
    if (m.type === 'arrived') party.arrive(String(m.id), String(m.name));
    else if (m.type === 'left') party.leave(String(m.id));
    else if (m.type === 'members' && !m.from && Array.isArray(m.ids)) party.resume(m.ids.map(String));
    else if (m.type === 'done' && m.from) party.answer(m.from, m.game, m.round, m.verdict, m.lantern);
    else if (m.type === 'back' && m.from) party.back(m.from, m.was);
    else if (m.type === 'ring' && m.from && (hops.get(m.from) ?? 0) < 0.3) { hop(m.from); room!.send({ type: 'ring', id: m.from }); }
  } else if (m.type === 'waiting') hostGone(true);
  else if (m.type === 'state' && Array.isArray(m.players)) { hostGone(false); onState(m as unknown as PartyState); }
  else if (m.type === 'ring' && m.id !== room?.id) hop(String(m.id));
  else if (m.type === 'closed') leave('The host left, so the room has closed.');
}

async function enter() {
  myName = $<HTMLInputElement>('name').value.trim();
  const typed = $<HTMLInputElement>('code').value.trim();
  if (!myName || isElsewhere('chrillion', typed, myName)) return;
  const code = codeFor('chrillion', typed);
  if (typed && !code) { $('refused').textContent = 'A room code has six letters, like CHKTQX, and never I or O. Check the message you were sent.'; $('code').focus(); return; }
  const button = $<HTMLButtonElement>('enter');
  button.disabled = true;
  $('refused').textContent = '';
  try {
    room = await openRoom(myName, code || undefined, onMessage, dropped);
    asked = '';
    try { localStorage.setItem('chrillion-name', myName); } catch { /* private window */ }
    if (room.host) {
      party = new Party(room.id, myName, (next) => { room?.send(next); onState(next); });
      onState(party.state);
    }
  } catch (error) {
    $('refused').textContent = (error as Error).message;
  }
  button.disabled = false;
}

/** The host's phone went to sleep: give it two minutes. */
let waiting: ReturnType<typeof setTimeout> | undefined;
function hostGone(on: boolean) {
  clearTimeout(waiting);
  $('lost').textContent = on ? `${hostName()} lost the connection. Waiting for them to come back.` : 'The connection dropped. Getting you back in.';
  $('lost').hidden = !on;
  if (on) waiting = setTimeout(() => leave('The host didn’t come back, so the room has closed.'), HOST_AWAY);
}

/** The connection broke: go back in and ask for the old place. A host's room waits for them. */
async function dropped() {
  const old = room;
  if (!old) return leave('The connection to the room was lost.');
  hostGone(false);
  $('lost').hidden = false;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const again = await openRoom(myName, old.code, onMessage, dropped, 'chrillion', old.key);
      if (room !== old) { again.close(); return; } // they left meanwhile
      room = again;
      if (again.host) room.id = old.id; // the climb still knows the host by the first one
      else room.send({ type: 'back', was: old.id } satisfies BackMessage);
      $('lost').hidden = true;
      return;
    } catch { await new Promise((wait) => setTimeout(wait, 1500)); }
    if (room !== old) return;
  }
  leave('The connection to the room was lost.');
}

function leave(why = '') {
  const was = room;
  room = null;
  was?.close();
  party?.stop();
  party = state = null;
  hostGone(false);
  home(why);
}

function askCode(code = '') {
  $<HTMLInputElement>('code').value = code;
  try { $<HTMLInputElement>('name').value ||= localStorage.getItem('chrillion-name') ?? ''; } catch { /* private window */ }
  $('enter').textContent = code ? 'Join the room' : 'Make a room';
  $('refused').textContent = '';
  show('join');
  $('name').focus();
}

async function invite() {
  const link = `${location.origin}${location.pathname}?join=${room!.code}`;
  try {
    await navigator.clipboard.writeText(link);
    $('lobbyHint').textContent = 'Link copied. Send it to your friends.';
  } catch {
    $('lobbyHint').textContent = link; // clipboard blocked: let them select it
  }
}

// ---- Sharing

const emojis = () => Array.from({ length: ROUNDS }, (_, i) => rankOf(results[i]?.points ?? 0).emoji).join('');
const heading = () => (climb ? `Chrillion, climb ${climb}` : 'Chrillion');

async function copy() {
  const text = `${heading()}\n${metres(heightOf(results))} up, at ${placeAt(heightOf(results))}\n${emojis()}\n${location.origin}${location.pathname}`;
  try {
    await navigator.clipboard.writeText(text);
    $('copied').textContent = 'Copied. Paste it to your friends.';
  } catch {
    $('copied').textContent = text; // clipboard blocked: let them select it
  }
}

async function save() {
  await Promise.all([artReady(), document.fonts.ready]);
  const card = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 });
  const c = card.getContext('2d')!;
  const top = heightOf(results);
  drawClimb(c, { w: 1080, h: 1350, x: 540, y: 520, reach: 480, height: top, time: 8, still: false, rising: 0, climbers: [{ name: '', height: top, colour: WOOL[0], hop: 0 }], santa: true, ruler: false, lantern: false });
  const shade = c.createLinearGradient(0, 700, 0, 1350);
  shade.addColorStop(0, '#2a040800'); shade.addColorStop(0.45, '#2a0408e0'); shade.addColorStop(1, '#2a0408');
  c.fillStyle = shade; c.fillRect(0, 700, 1080, 650);
  c.textAlign = 'center';
  const line = (text: string, y: number, font: string, colour = '#f9ead6') => { c.font = font; c.fillStyle = colour; c.fillText(text, 540, y); };
  line(metres(top), 1000, '170px "Berkshire Swash"', '#e0ae55');
  line(`I reached ${placeAt(top)}`, 1075, '48px "Alegreya Sans"');
  line(emojis(), 1180, '66px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif');
  line(heading(), 1285, '56px "Berkshire Swash"');
  const link = el('a');
  link.download = 'chrillion.png';
  link.href = card.toDataURL('image/png');
  link.click();
}

// ---- The clock: a string of 25 lights, one going out every second

$('bulbs').append(...Array.from({ length: SECONDS }, (_, i) => {
  const bulb = el('i');
  bulb.style.setProperty('--sag', String(Math.sin((((i / (SECONDS - 1)) * 3) % 1) * Math.PI)));
  return bulb;
}));
let lastBulbs = -1;
function bulbs(seconds: number) {
  const lit = Math.ceil(seconds);
  if (lit === lastBulbs) return;
  lastBulbs = lit;
  [...$('bulbs').children].forEach((bulb, i) => { bulb.className = i < lit ? '' : 'out'; });
  $('bulbs').classList.toggle('low', lit <= 5);
  if (lit <= 5 && lit > 0 && running) { sound.tick(lit); if (lit === 5) $('count').textContent = 'Five seconds left'; } else $('count').textContent = '';
}

// ---- Buttons

$('play').onclick = () => startClimb(true);
$('free').onclick = () => startClimb(false);
$('rules').onclick = () => $<HTMLDialogElement>('help').showModal();
$('form').onsubmit = (event) => { event.preventDefault(); void answer(); };
skip.onclick = () => decide(null, 'Skipped.');
lantern.onclick = () => { if (!running || !lanternLeft) return; lanternLit = !lanternLit; drawLantern(); sound.lantern(lanternLit); input.focus(); };
$('next').onclick = () => (party ? party.next() : round + 1 < ROUNDS ? ask(round + 1) : finish());
$('again').onclick = () => (party ? party.start() : startClimb(false));
$('friends').hidden = !hasRooms;
$('friends').onclick = () => askCode();
$('joinForm').onsubmit = (event) => { event.preventDefault(); void enter(); };
$('code').oninput = () => { $('enter').textContent = $<HTMLInputElement>('code').value ? 'Join the room' : 'Make a room'; };
$('back').onclick = () => home();
$('leaveLobby').onclick = () => leave();
$('home').onclick = () => (room ? leave() : home());
$('begin').onclick = () => party!.start();
$('invite').onclick = invite;
$('ringLobby').onclick = $('ringReveal').onclick = ring;
$('copy').onclick = copy;
$('save').onclick = () => void save();
const drawSound = () => $('sound').setAttribute('aria-pressed', String(sound.on));
$('sound').onclick = () => { sound.toggle(); drawSound(); };
drawSound();
addEventListener('pointerdown', () => { sound.wake(); visit.hurry(); });
addEventListener('keydown', () => sound.wake());

$('ladder').append(...[...RANKS].reverse().map((rank, i, all) => {
  const item = el('li'), words = el('div');
  words.append(el('b', rank.name), el('span', rank.line, 'soft'));
  item.append(rankIcon(rank.id), words, el('span', rank.from === 0 ? '0' : `${rank.from} to ${i ? all[i - 1].from - 5 : 100}`, 'worth'));
  return item;
}));

// ---- The climb, drawn behind everything

let ratio = 1;
function resize() {
  ratio = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
}
new ResizeObserver(resize).observe(canvas);
resize();

/** Beside the words on a wide screen; above them on a tall one. */
function place(w: number, h: number) {
  if (w > h && w > 620) return { x: w * 0.7, y: h * (screen === 'ask' || screen === 'reveal' ? 0.46 : 0.4), reach: w * 0.25 };
  return { x: w / 2, y: Math.min(h * 0.27, 250), reach: w * 0.44 };
}
let at = { x: 0, y: 0, reach: 0 };
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running) {
    left -= dt;
    bulbs(left);
    if (left <= 0) decide(null, 'The lights went out.');
  }
  const ease = 1 - Math.exp(-dt * 1.7);
  const goal = screen === 'start' || screen === 'join' || screen === 'lobby' ? 0 : heightOf(results);
  const rest = goal - height;
  height = still.matches || Math.abs(rest) < 1.5 ? goal : height + rest * ease;
  if (!$('altitude').hidden) $('height').textContent = metres(height);
  const climbers: Climber[] = [{ name: myName, height, colour: WOOL[0], hop: hops.get(room?.id ?? '') ?? 0 }];
  for (const p of screen === 'start' || screen === 'join' ? [] : others()) {
    const was = friendHeights.get(p.id) ?? 0, to = screen === 'lobby' ? 0 : p.points * METRES_PER_POINT;
    const is = still.matches ? to : was + (to - was) * ease;
    friendHeights.set(p.id, is);
    climbers.push({ name: p.name, height: is, colour: woolOf(p), hop: hops.get(p.id) ?? 0 });
  }
  for (const [id, n] of hops) if (n <= dt) hops.delete(id); else hops.set(id, n - dt);
  const w = canvas.width / ratio, h = canvas.height / ratio, want = place(w, h);
  at = at.x && !still.matches ? { x: at.x + (want.x - at.x) * ease * 2, y: at.y + (want.y - at.y) * ease * 2, reach: want.reach } : want;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawClimb(ctx, { w, h, ...at, height, time: now / 1000, still: still.matches, rising: Math.max(0, rest), climbers, santa: screen !== 'end', ruler: screen !== 'join' && screen !== 'lobby' && !(screen === 'end' && h > w), lantern: lanternLit && screen === 'ask' });
  visit.draw(dt, still.matches);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Going to another page leaves the room at once, or the others would sit waiting for a page that is asleep.
addEventListener('pagehide', () => { if (room) leave('You left the room.'); });

home();
const asking = new URLSearchParams(location.search), sent = sentHere('chrillion');
const invited = codeFor('chrillion', sent?.code ?? asking.get('join') ?? asking.get('room') ?? ''); // ?room= is in older links
if (invited && hasRooms) {
  askCode(invited);
  if (sent) { $<HTMLInputElement>('name').value = sent.name; void enter(); }
}
