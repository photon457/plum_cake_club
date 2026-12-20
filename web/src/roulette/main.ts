// Resolution Roulette on a phone. The server decides everything; this draws what it says and sends back what you do.
import { codeFor } from '../../../shared/codes';
import { isElsewhere, sentHere } from '../join';
import { HOUSE, MAX_HANDS, MAX_NAME, MAX_TEXT, MIN_PLAYERS, type CapsulePerson, type CapsuleView, type ClientMessage, type RoomView, type ServerMessage } from '../../../shared/roulette/protocol';
import { hasServer, openLine, type Line } from './net';

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const panel = $('.panel'), tin = $('.tin'), slips = $('.slips'), roomTag = $('.bar-room'), leave = $<HTMLButtonElement>('#leave'), lost = $('.lost');

// ---------------------------------------------------------------- small helpers
type Child = Node | string | false | null | undefined;
/** Builds an element. Text always goes in as text, never as HTML, because players wrote most of it. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Record<string, unknown>> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return el;
}
const button = (text: string, onclick: () => void, props: Record<string, unknown> = {}) => h('button', { type: 'button', onclick, ...props }, text);
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const date = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace(/ /g, '\u00a0'); // never split over two lines
const face = (line: string) => h('div', { class: 'says' }, h('img', { src: '/assets/landing/appachan-face.webp', width: 260, height: 260, alt: 'Appachan' }), h('p', {}, line));
const paper = (text: string, ...more: Child[]) => h('div', { class: 'paper' }, h('p', { class: 'paper-text' }, text), ...more);

async function share(button: HTMLElement, title: string, text: string, url: string) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title, text, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    const before = button.textContent;
    button.textContent = 'Link copied';
    setTimeout(() => { button.textContent = before; }, 2000);
  } catch { prompt('Copy this link', url); }
}

// ---------------------------------------------------------------- who am I
interface Seat { room: string; token: string; name: string }
const read = (store: Storage): Seat | null => {
  try {
    const s = JSON.parse(store.getItem('roulette') ?? 'null') as Seat | null;
    return s && { ...s, room: codeFor('roulette', s.room) ?? '' }; // seats saved before codes had six letters
  } catch { return null; }
};
// This tab goes straight back to its seat. Another tab on the same phone is asked first, so two people can share a laptop.
let seat = read(sessionStorage);
const keep = (s: Seat | null) => {
  seat = s;
  for (const store of [sessionStorage, localStorage]) { if (s) store.setItem('roulette', JSON.stringify(s)); else store.removeItem('roulette'); }
};

const params = new URLSearchParams(location.search);
const tinId = params.get('tin')?.toLowerCase() ?? '';
const sent = sentHere('roulette');
let invited = codeFor('roulette', sent?.code ?? params.get('join') ?? '') ?? '';

let line: Line | null = null;
let view: RoomView | null = null;
let ahead = 0; // how far the server's clock is ahead of this phone's
const serverNow = () => Date.now() + ahead;
const send = (m: ClientMessage) => line?.send(m);

// ---------------------------------------------------------------- drawing
let shownKey = '';
/** What this screen sends just before its time runs out, so nobody loses what they had typed or picked. */
let lastCall: (() => void) | null = null;
/** Swaps the screen. The same key means the same screen with fresh facts, so focus stays where it was. */
function screen(key: string, ...children: Child[]) {
  const same = key === shownKey, focused = document.activeElement?.id;
  shownKey = key;
  if (!same) lastCall = null;
  panel.replaceChildren(...children.filter((c): c is Node | string => Boolean(c)));
  if (same) { if (focused) document.getElementById(focused)?.focus({ preventScroll: true }); return; }
  scrollTo({ top: 0 });
  const title = panel.querySelector<HTMLElement>('h1, h2');
  if (title && view) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  if (!still.matches) panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
}

/** The tin on the table: how many slips stick out, and whether the lid is off, waiting above it, or on. */
function setTin(count: number, lid: 'off' | 'ready' | 'on', stage: string) {
  document.body.dataset.stage = stage;
  const was = tin.dataset.lid;
  tin.dataset.lid = lid;
  tin.classList.toggle('closing', lid === 'on' && was === 'ready' && !still.matches);
  while (slips.children.length > count) slips.lastElementChild!.remove();
  while (slips.children.length < count) {
    const i = slips.children.length;
    const s = h('img', { src: '/assets/landing/slip.webp', width: 360, height: 232, alt: '' });
    s.style.setProperty('--x', `${[0, -17, 16, -7, 9, -24, 24, 2, -13][i % 9]}%`);
    s.style.setProperty('--turn', `${[64, 78, 101, 112, 83, 95, 70, 88, 107][i % 9]}deg`);
    s.style.setProperty('--sink', `${[0, 5, 3, -3, 6, 2, 4, -4, 1][i % 9]}%`);
    slips.append(s);
  }
}

/** Felt numbers from the landing page's countdown. */
function felt(text: string) {
  return h('span', { class: 'felt' }, ...[...text].map((n) => { const d = h('i'); d.style.setProperty('--n', n); return d; }));
}

// ---------------------------------------------------------------- one clock for every countdown on the page
let ticking: (() => void) | null = null;
setInterval(() => ticking?.(), 250);

/** A fuse that burns down to the deadline, like the one under the New Year countdown. */
function fuse(deadline: number, total: number) {
  const cord = h('div', { class: 'fuse-cord' }), text = h('span', { class: 'fuse-time', role: 'timer' });
  let poked = 0;
  ticking = () => {
    const left = deadline - serverNow();
    cord.style.width = `${Math.max(0, Math.min(1, left / total)) * 100}%`;
    const s = Math.max(0, Math.ceil(left / 1000));
    const words = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`;
    if (text.textContent !== words) text.textContent = words;
    if (left < 2000 && lastCall) { const call = lastCall; lastCall = null; call(); }
    if (left < -200 && Date.now() - poked > 1500) { poked = Date.now(); send({ type: 'poke' }); }
  };
  const el = h('div', { class: 'fuse' }, h('div', { class: 'fuse-track' }, cord), text);
  queueMicrotask(() => ticking?.());
  return el;
}

/** Felt numbers counting down to the opening. `done` runs when it is time, and again every moment until the screen changes. */
function untilOpen(opensAt: number, trial: boolean, done: () => void) {
  const clock = h('div', { class: 'clock', 'aria-hidden': 'true' }), words = h('p', { class: 'sr-only' });
  let shown = '', asked = 0;
  ticking = () => {
    const left = Math.max(0, opensAt - serverNow()), s = Math.ceil(left / 1000), m = Math.ceil(left / 60_000);
    // The last hour is the exciting one, so that is when the seconds show.
    const parts: [number, string][] = trial ? [[s, 'seconds']] : s < 3600 ? [[Math.floor(s / 60), 'minutes'], [s % 60, 'seconds']]
      : [[Math.floor(m / 1440), 'days'], [Math.floor(m / 60) % 24, 'hours'], [m % 60, 'minutes']];
    const key = parts.join();
    if (key !== shown) {
      shown = key;
      clock.replaceChildren(...parts.map(([n, unit]) => h('div', {}, felt(String(n).padStart(2, '0')), h('small', {}, unit))));
      words.textContent = `${parts.map(([n, unit]) => `${n} ${unit}`).join(', ')} left`;
    }
    if (!left && Date.now() - asked > 1500) { asked = Date.now(); done(); }
  };
  ticking();
  return [clock, words];
}

// ---------------------------------------------------------------- before a room
function home(problem = '') {
  ticking = null;
  setTin(3, 'off', 'home');
  roomTag.hidden = leave.hidden = true;
  const guest = Boolean(invited);
  const saved = read(localStorage);
  const name = h('input', { id: 'name', maxlength: MAX_NAME, autocomplete: 'given-name', value: sent?.name ?? saved?.name ?? '', required: true });
  const code = h('input', { id: 'code', class: 'code-input', maxlength: 10, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const note = h('p', { class: 'problem', role: 'alert' }, problem);
  const go = (typed?: string) => {
    const n = name.value.trim();
    if (!n) { note.textContent = 'Type your name first, so the others know who to blame.'; name.focus(); return; }
    if (typed && isElsewhere('roulette', typed, n)) return;
    const room = typed === undefined ? undefined : codeFor('roulette', typed);
    if (room === null) { note.textContent = 'A room code has six letters, like RRKTQX, and never I or O. Check the message you were sent.'; code.focus(); return; }
    note.textContent = '';
    begin({ room: room ?? '', token: '', name: n });
  };
  screen('home',
    h('h1', {}, 'Resolution Roulette'),
    h('p', { class: 'lead' }, 'Write a New Year resolution for a friend. Guess who wrote yours. Then seal everything in a biscuit tin until New Year’s Day.'),
    !hasServer && h('p', { class: 'problem' }, 'Rooms are not switched on for this site yet.'),
    saved && saved.room !== seat?.room && (!guest || saved.room === invited) && h('p', { class: 'back' }, button(`Go back to room ${saved.room} as ${saved.name}`, () => begin(saved), { class: 'quiet' })),
    h('form', { class: 'stack', novalidate: true, onsubmit: (e: Event) => { e.preventDefault(); go(guest ? invited : undefined); } },
      h('label', { for: 'name' }, 'Your name'), name,
      h('button', { disabled: !hasServer }, guest ? `Join room ${invited}` : 'Open a room')),
    !guest && h('form', { class: 'stack join', novalidate: true, onsubmit: (e: Event) => { e.preventDefault(); go(code.value); } },
      h('label', { for: 'code' }, 'Already have a code?'),
      h('div', { class: 'row' }, code, h('button', { disabled: !hasServer }, 'Join the room'))),
    note,
    guest && button('Open a new room instead', () => { invited = ''; history.replaceState(null, '', '/roulette/'); home(); }, { class: 'quiet' }),
    h('p', { class: 'small' }, 'For 3 to 8 people, each on their own phone.'));
}

function begin(who: Seat) {
  if (!hasServer) return;
  seat = who;
  const hello = (): ClientMessage => ({ type: 'join', name: seat!.name, ...(seat!.room && { room: seat!.room }), ...(seat!.token && { token: seat!.token }) });
  line?.close();
  view = null;
  line = openLine(hello, hear, (yes) => { lost.hidden = yes; });
}

function goHome(problem = '', forget = true) {
  line?.close();
  line = null; view = null; lost.hidden = true;
  if (forget) keep(null); else seat = null;
  home(problem);
}

function hear(m: ServerMessage) {
  if (m.type === 'joined') { keep({ room: m.room, token: m.token, name: seat!.name }); return; }
  if (m.type === 'refused') { goHome(m.reason, Boolean(m.gone || seat?.token)); return; }
  if (m.type === 'room') {
    if (view && view.code === m.code && m.version < view.version) return; // two updates can overtake each other
    ahead = m.now - Date.now();
    const before = view;
    view = m;
    draw(m, before);
  }
}

leave.onclick = () => {
  if (view && view.phase !== 'lobby' && view.phase !== 'sealed' && !confirm('Leave this game? The others will go on without you.')) return;
  send({ type: 'leave' });
  setTimeout(() => { history.replaceState(null, '', '/roulette/'); goHome(); }, 60);
};

// ---------------------------------------------------------------- the game
const IDEAS = [
  'Stop replying “k” to every message.', 'Actually go to the gym you pay for.', 'Learn to cook rice without calling anyone.', 'Arrive on time once, just to see how it feels.',
  'Stop saying “we should meet soon” and name a day.', 'Water the plant. It has been trying to tell you.', 'Give back the books. All eleven.', 'Sleep before the milkman wakes up.',
  'Stop starting new shows until you finish one.', 'Tell people your good news before your status does.', 'Cook the thing you keep saving videos of.', 'Laugh at your own joke only after somebody else has.',
  'Take the stairs when there is only one floor.', 'Answer the phone when your mother calls the first time.', 'Let somebody else choose the film.', 'Throw away the charger that only works at an angle.',
];
let idea = Math.floor(Math.random() * IDEAS.length);
const draft = { for: '', other: '', own: '' };
let choice: { card: string; target: string; author: string; sure: boolean } = { card: '', target: '', author: '', sure: false };
let revealed = { id: '', at: 0 };

let howOpen = false;
function howTo() {
  const el = h('details', { class: 'how', open: howOpen, ontoggle: () => { howOpen = el.open; } }, h('summary', {}, 'How it works'), h('ol', {},
    h('li', {}, 'Everyone secretly draws a name and writes a resolution for that person, and a real one for themselves.'),
    h('li', {}, 'The slips come out one by one, with a few from Appachan mixed in. Guess who it is for (1 point) and who wrote it (2 points).'),
    h('li', {}, 'Each person your slip fools is a point for you.'),
    h('li', {}, 'The real ones go into the tin unread, with a prophecy for each of you, until New Year’s Day.')));
  return el;
}

function draw(v: RoomView, before: RoomView | null) {
  const names = new Map(v.people.map((p) => [p.id, p.name] as const)).set(HOUSE, 'Appachan');
  const name = (id: string) => names.get(id) ?? 'Someone';
  const me = v.people.find((p) => p.id === v.you)!, isHost = v.host === v.you, hostName = name(v.host);
  const waiting = v.people.filter((p) => !p.done).map((p) => (p.here ? p.name : `${p.name} (away)`));
  roomTag.hidden = leave.hidden = false;
  roomTag.textContent = `Room ${v.code}`;
  ticking = null;

  if (v.phase === 'lobby') {
    setTin(0, 'off', 'lobby');
    const link = `${location.origin}/roulette/?join=${v.code}`;
    const missing = MIN_PLAYERS - v.people.filter((p) => p.here).length;
    const invite = button('Send the invitation', () => share(invite, 'Resolution Roulette', `Join my New Year game. The code is ${v.code}.`, link), { id: 'invite', class: 'quiet' });
    screen('lobby',
      h('h2', {}, 'Get everyone in'),
      h('p', { class: 'code', 'aria-label': `The code is ${[...v.code].join(' ')}` }, ...[...v.code].map((c) => h('span', { 'aria-hidden': 'true' }, c))),
      invite,
      h('ul', { class: 'people' }, ...v.people.map((p) => h('li', { class: p.here ? '' : 'away' }, p.name, p.id === v.you && h('small', {}, ' you'), !p.here && h('small', {}, ' away')))),
      isHost && h('label', { class: 'tick' }, h('input', { type: 'checkbox', id: 'trial', checked: v.trial, onchange: (e: Event) => send({ type: 'trial', on: (e.target as HTMLInputElement).checked }) }),
        h('span', {}, `Practice run: the tin opens after one minute, not on ${date(v.opensAt)}.`)),
      howTo(),
      !isHost && v.trial && h('p', { class: 'small' }, 'This is a practice run. The tin opens a minute after it is sealed.'),
      isHost ? button('Draw names', () => send({ type: 'start' }), { id: 'start', disabled: missing > 0 }) : h('p', { class: 'status', role: 'status' }, `Waiting for ${hostName} to draw the names.`),
      isHost && missing > 0 && h('p', { class: 'status', role: 'status' }, missing === 1 ? 'One more person and you can start.' : 'Two more people and you can start.'));
    return;
  }

  if (v.phase === 'write') {
    const done = v.people.filter((p) => p.done).length;
    setTin(done, 'off', me.done ? 'wait' : 'write');
    if (me.done) {
      const late = !v.writeFor;
      screen(late ? 'sitting' : 'written', fuse(v.deadline!, 240_000), h('h2', {}, late ? 'You are in for the guessing' : 'Folded and in the tin'),
        late && h('p', {}, 'The names were drawn without you this time.'),
        h('p', { class: 'status', role: 'status' }, waiting.length ? `Still writing: ${list(waiting)}.` : 'Everyone is done.'));
      return;
    }
    const who = name(v.writeFor!), key = `write-${v.hand}-${v.writeFor}`;
    if (shownKey === key && before?.phase === 'write') { resume(v.deadline!); return; } // never touch a box someone is typing in
    const draftFor = `${v.code}-${v.hand}-${v.writeFor}`;
    if (draft.for !== draftFor) Object.assign(draft, { for: draftFor, other: '', own: '' });
    const ideas = button('Give me an idea', () => { other.value = draft.other = IDEAS[idea++ % IDEAS.length]; other.focus(); }, { class: 'quiet' });
    /** An idea may replace an empty box or another idea, never your own words. */
    const mayHelp = () => { ideas.disabled = Boolean(other.value.trim()) && !IDEAS.includes(other.value); };
    const other = h('textarea', { id: 'other', maxlength: MAX_TEXT, rows: 3, oninput: () => { draft.other = other.value; mayHelp(); } });
    const own = h('textarea', { id: 'own', maxlength: MAX_TEXT, rows: 2, oninput: () => { draft.own = own.value; } });
    other.value = draft.other; own.value = draft.own;
    mayHelp();
    const note = h('p', { class: 'problem', role: 'alert' });
    screen(key, fuse(v.deadline!, 240_000), h('h2', {}, `You drew ${who}`),
      h('form', {
        class: 'stack', novalidate: true, onsubmit: (e: Event) => {
          e.preventDefault();
          const empty = !other.value.trim() ? other : v.needOwn && !own.value.trim() ? own : null;
          if (empty) { note.textContent = empty === other ? `Write something for ${who} first.` : 'Write one for yourself too. It stays in the tin.'; empty.focus(); return; }
          send({ type: 'write', other: other.value, own: own.value });
        },
      },
        h('label', { for: 'other' }, v.hand > 1 ? `Another resolution, this time for ${who}` : `A resolution for ${who}`),
        h('p', { class: 'small' }, 'Everyone will guess who wrote it, so disguise yourself.'),
        other, ideas,
        v.needOwn && h('label', { for: 'own' }, 'A real one for yourself'),
        v.needOwn && h('p', { class: 'small' }, v.trial ? 'It goes straight into the tin. Nobody sees it until the tin opens.' : `It goes straight into the tin. Nobody sees it until ${date(v.opensAt)}.`),
        v.needOwn && own,
        v.ai && h('p', { class: 'small' }, 'An AI reads all of these to write everyone’s prophecy, so keep secrets out of it.'),
        h('button', {}, v.needOwn ? 'Fold them up' : 'Fold it up')),
      note);
    lastCall = () => send({ type: 'write', other: draft.other, own: draft.own, late: true });
    return;
  }

  if (v.phase === 'guess' || v.phase === 'reveal') {
    const c = v.card!, id = `${v.code}-${c.number}-${c.text}`;
    setTin(c.of - c.number, 'off', v.phase);
    const count = h('p', { class: 'small' }, `${v.hand > 1 ? `Round ${v.hand}, slip` : 'Slip'} ${c.number} of ${c.of}`);

    if (v.phase === 'guess' && !c.guess) {
      const key = `guess-${id}`;
      if (shownKey === key && before?.deadline === v.deadline) { resume(v.deadline!); return; }
      if (choice.card !== id) choice = { card: id, target: '', author: '', sure: false };
      const lock = h('button', {}, 'Lock it in');
      const sets = { target: h('fieldset'), author: h('fieldset') };
      const fill = (kind: 'target' | 'author', legend: string, ids: string[]) => sets[kind].replaceChildren(h('legend', {}, legend), h('div', { class: 'names' }, ...ids.map((p) => h('label', {},
        h('input', {
          type: 'radio', name: kind, value: p, checked: choice[kind] === p, onchange: () => {
            choice[kind] = p;
            const rival = kind === 'target' ? 'author' : 'target'; // nobody writes for themselves
            if (choice[rival] === p) { choice[rival] = ''; sets[rival].querySelector<HTMLInputElement>(`input[value="${p}"]`)!.checked = false; }
            ready();
          },
        }), h('span', {}, p === v.you ? `${name(p)} (me)` : name(p))))));
      const guess = () => { if (choice.target && choice.author) send({ type: 'guess', card: c.number, target: choice.target, author: choice.author, sure: choice.sure }); };
      const sure = h('input', { type: 'checkbox', id: 'sure', checked: choice.sure, onchange: () => { choice.sure = sure.checked; } });
      const ready = () => { lock.disabled = !choice.target || !choice.author; };
      fill('target', 'Who is it for?', v.people.map((p) => p.id));
      fill('author', 'Who wrote it?', [...v.people.map((p) => p.id).filter((p) => p !== v.you), HOUSE]);
      ready();
      screen(key, fuse(v.deadline!, 75_000), h('h2', { class: 'sr-only' }, `Slip ${c.number}`), count, paper(c.text),
        c.mine && h('p', { class: 'secret' }, 'You wrote this one. Guess anyway, so nobody notices.'),
        h('form', { class: 'stack', onsubmit: (e: Event) => { e.preventDefault(); guess(); } }, sets.target, sets.author,
          c.canSwear ? h('label', { class: 'tick swear' }, sure, h('span', {}, h('b', {}, 'Swear on it. '), 'Right about the writer earns 4 instead of 2. Wrong gives the writer 2. You can do this once a round.')) : h('p', { class: 'small' }, 'You have already sworn on a slip this round.'),
          lock));
      lastCall = guess;
      return;
    }
    if (v.phase === 'guess') {
      screen(`locked-${id}`, fuse(v.deadline!, 75_000), h('h2', { class: 'sr-only' }, 'Locked in'), count, paper(c.text),
        h('p', {}, `You said it is for ${name(c.guess!.target)}, from ${name(c.guess!.author)}.${c.guess!.sure ? ' You swore on it.' : ''}`),
        h('p', { class: 'status', role: 'status' }, `Waiting for ${list(waiting)}.`));
      return;
    }

    const a = c.answer!, mine = a.results.find((r) => r.id === v.you), target = name(a.target), writer = name(a.author);
    const points = (n: number) => `That is ${n} for you.`;
    const told = a.author === v.you ? (a.fooled ? `You fooled ${a.fooled === 1 ? 'one person' : `${a.fooled} people`}. ${points(a.earned)}` : 'You fooled nobody this time.')
      : !mine ? 'You did not guess in time.'
        : mine.said.sure ? (mine.author ? `You swore on it, and you were right. ${points(mine.points)}` : `You swore on it, and it was ${writer}.${a.author === HOUSE ? '' : ` ${writer} gets 2.`}`)
          : mine.points === 3 ? `You got both right. ${points(3)}` : mine.author ? `You knew who wrote it. ${points(2)}` : mine.target ? `You knew who it was for. ${points(1)}` : 'You got neither.';
    const last = c.number === c.of, judge = v.people.find((p) => p.id === a.target);
    const stamp = a.verdict && h('span', { class: `stamp ${a.verdict}` }, a.verdict === 'fair' ? 'Fair' : 'Slander');
    // The answer arrives in pieces. A redraw part way through carries on from where it was.
    if (revealed.id !== id) revealed = { id, at: before?.phase === 'guess' ? Date.now() : 0 };
    const beat = (seconds: number, el: HTMLElement) => {
      const wait = seconds * 1000 - (Date.now() - revealed.at);
      if (wait > -350) { el.classList.add('beat'); el.style.setProperty('--wait', `${wait}ms`); }
      return el;
    };
    const blames = h('ul', { class: 'blames' }, ...a.results.map((r) => h('li', {},
      h('span', {}, `${name(r.id)} ${r.said.sure ? 'swore it was' : r.author ? 'caught' : 'blamed'} ${name(r.said.author)}`), r.points > 0 && h('b', {}, `+${r.points}`))),
      a.bluff && h('li', {}, h('span', {}, `${writer} pointed at ${name(a.bluff)}`), a.earned > 0 && h('b', {}, `+${a.earned}`)));
    screen(`reveal-${id}`, fuse(v.deadline!, 60_000), count,
      paper(c.text, h('p', { class: 'paper-sign' }, beat(.5, h('span', {}, `For ${target}, `)), beat(1.7, h('span', {}, `from ${writer}`))), stamp),
      beat(2.4, face(a.line)),
      beat(3, h('h2', { class: 'told' }, told)),
      (a.results.length > 0 || a.bluff) && beat(3, blames),
      !a.verdict && (a.target === v.you
        ? beat(3, h('div', { class: 'verdict' }, h('p', {}, 'This was about you. Is it fair?'), h('div', { class: 'row' }, ...(['fair', 'slander'] as const).map((verdict) => button(verdict === 'fair' ? 'Fair' : 'Slander', () => send({ type: 'verdict', card: c.number, verdict }), { id: verdict })))))
        : judge?.here && beat(3, h('p', { class: 'status', role: 'status' }, `${target} is deciding whether that is fair or slander.`))),
      beat(3, isHost ? button(last ? 'See the scores' : 'Pull the next slip', () => send({ type: 'next' }), { id: 'next' }) : h('p', { class: 'small' }, `${hostName} ${last ? 'shows the scores' : 'pulls the next slip'} when you have finished arguing.`)));
    return;
  }

  const table = () => h('table', { class: 'scores' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Name')), h('th', { scope: 'col' }, 'Guessing'), h('th', { scope: 'col' }, 'Fooling'), h('th', { scope: 'col' }, 'Total'))),
    h('tbody', {}, ...v.scores!.map((s) => h('tr', {}, h('th', { scope: 'row' }, name(s.id)), h('td', {}, String(s.detective)), h('td', {}, String(s.liar)), h('td', {}, String(s.detective + s.liar))))));
  const titles = () => h('dl', { class: 'titles' }, ...([['Master Detective', v.detectives!], ['Master Liar', v.liars!]] as const).map(([t, who]) => h('div', {}, h('dt', {}, t), h('dd', {}, who.length ? list(who.map(name)) : 'Nobody'))));

  if (v.phase === 'scores') {
    setTin(9, 'off', 'scores');
    screen('scores', h('h2', {}, 'The results are in'), titles(), table(),
      isHost && button('Seal the tin', () => send({ type: 'seal' }), { id: 'seal' }),
      isHost && v.hand < MAX_HANDS && v.people.filter((p) => p.here).length >= MIN_PLAYERS && button('Draw names again first', () => send({ type: 'more' }), { id: 'more', class: 'quiet' }),
      isHost && v.hand < MAX_HANDS && h('p', { class: 'small' }, 'Another draw keeps the scores and puts more slips in the same tin.'),
      !isHost && h('p', { class: 'status', role: 'status' }, v.hand < MAX_HANDS ? `${hostName} can draw names again, or put the lid on.` : `${hostName} will put the lid on.`));
    return;
  }

  if (v.phase === 'sealing') {
    setTin(9, 'ready', 'sealing');
    const clock = h('div', { class: 'clock', 'aria-hidden': 'true' });
    screen('sealing', h('h2', {}, 'Last look inside'), h('p', {}, 'Everything you wrote, the scores and a prophecy for each of you go in.'), clock);
    let shown = -1, poked = 0;
    ticking = () => {
      const left = v.sealAt! - serverNow(), s = Math.max(0, Math.ceil(left / 1000));
      if (s !== shown) { shown = s; clock.replaceChildren(felt(String(s))); }
      if (left < 0 && Date.now() - poked > 1500) { poked = Date.now(); send({ type: 'poke' }); }
    };
    ticking();
    return;
  }

  // sealed
  setTin(9, 'on', 'sealed');
  const link = `${location.origin}/roulette/?tin=${v.capsule}`;
  const spread = button('Send everyone the link', () => share(spread, 'Our Resolution Roulette tin', v.trial ? 'Our tin opens in a minute.' : `Our tin opens on ${date(v.opensAt)}. Keep this link.`, link), { id: 'spread' });
  const ready = serverNow() >= v.opensAt;
  screen(`sealed-${ready}`, h('h2', {}, ready ? 'It is time' : v.trial ? 'Sealed, for one minute' : `Sealed until ${date(v.opensAt)}`),
    ready ? h('a', { class: 'button', id: 'open', href: link }, 'Open the tin')
      : h('div', {}, ...untilOpen(v.opensAt, v.trial, () => { if (view === v) draw(v, v); })),
    !ready && !v.trial && h('p', {}, 'It opens at the stroke of midnight, Indian time. This link is the only way back to the tin, and not even changing your phone’s clock will open it early.'),
    h('p', { class: 'link' }, h('a', { href: link }, link.replace(/^https?:\/\//, ''))),
    h('div', { class: 'row' }, spread, !ready && !v.trial && button('Put it in my calendar', () => calendar(link, v.opensAt, v.people.map((p) => p.name)), { class: 'quiet' })),
    titles(),
    isHost ? button('Play again with everyone', () => send({ type: 'again' }), { id: 'again', class: 'quiet' }) : h('p', { class: 'small' }, `${hostName} can start another game with a new tin.`));
}
/** Someone else did something while we are typing: keep our screen and its fuse as they are. */
function resume(deadline: number) {
  const cord = panel.querySelector<HTMLElement>('.fuse');
  if (cord) cord.replaceWith(fuse(deadline, view!.phase === 'write' ? 240_000 : 75_000));
}

/** A calendar file with an alarm, so everybody is there when the tin opens. */
function calendar(link: string, when: number, who: string[]) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
  const safe = (s: string) => s.replace(/[\\;,]/g, '\\$&');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Plum Cake Club//Resolution Roulette//EN', 'BEGIN:VEVENT', `UID:${link.slice(-32)}@family-games`, `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(when)}`, `DTEND:${stamp(when + 3_600_000)}`, 'SUMMARY:Open the Resolution Roulette tin', `DESCRIPTION:${safe(`With ${list(who)}. ${link}`)}`, `URL:${link}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:The tin opens in ten minutes', 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  const a = h('a', { href: window.URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })), download: 'open-the-tin.ics' });
  a.click();
  setTimeout(() => window.URL.revokeObjectURL(a.href), 5000);
}

// ---------------------------------------------------------------- the tin, from its own link
function visitTin() {
  screen('loading', h('p', {}, 'Looking for your tin.'));
  setTin(0, 'on', 'sealed');
  if (!hasServer) { screen('off', h('h1', {}, 'Tins can’t be opened here yet'), h('p', {}, 'The game server is not switched on for this site.')); return; }
  line = openLine(() => ({ type: 'capsule', id: tinId }), (m) => {
    if (m.type === 'nothing') { ticking = null; screen('nothing', h('h1', {}, 'No tin here'), h('p', {}, 'Check that you have the whole link. It ends in 32 letters and numbers.'), h('p', {}, h('a', { class: 'button', href: '/roulette/' }, 'Start a new one'))); }
    if (m.type === 'capsule') { ahead = m.now - Date.now(); if (m.open) openTin(m); else shutTin(m); }
  }, (yes) => { lost.hidden = yes; });
}

function shutTin(c: CapsuleView) {
  setTin(0, 'on', 'sealed');
  screen('shut', h('h1', {}, 'Not yet'), h('p', {}, c.trial ? 'This practice tin opens in a moment.' : `This tin opens on ${date(c.opensAt)}, at midnight in India. It was sealed on ${date(c.sealedAt)}.`),
    h('div', {}, ...untilOpen(c.opensAt, c.trial, () => send({ type: 'capsule', id: c.id }))), h('p', {}, `Inside: ${list(c.people.map((p) => p.name))}.`));
}

let voter = localStorage.getItem(`tin-${tinId}`) ?? '';
const unfolded = new Set<string>();
function openTin(c: CapsuleView) {
  ticking = null;
  setTin(9, 'off', 'opened');
  const name = (id: string) => (id === HOUSE ? 'Appachan' : c.people.find((p) => p.id === id)?.name ?? 'Someone');
  const asked = h('fieldset', { class: 'who' }, h('legend', {}, 'Who are you?'), h('p', { class: 'small' }, 'Then you can promise to check on the others.'), h('div', { class: 'names' }, ...c.people.map((p) => h('label', {},
    h('input', { type: 'radio', name: 'voter', id: `voter-${p.id}`, value: p.id, checked: voter === p.id, onchange: () => { voter = p.id; localStorage.setItem(`tin-${tinId}`, voter); openTin(c); } }), h('span', {}, p.name)))));
  const person = (p: CapsulePerson) => {
    if (!unfolded.has(p.id)) return h('article', { class: 'year' }, h('h2', {}, p.name), button(`Unfold what ${p.name} wrote`, () => { unfolded.add(p.id); openTin(c); document.getElementById(`slip-${p.id}`)?.focus(); }, { id: `unfold-${p.id}`, class: 'quiet' }));
    const others = p.witnesses ?? [], mine = others.includes(voter);
    return h('article', { class: 'year' }, h('h2', { id: `slip-${p.id}`, tabindex: -1 }, p.name),
      p.own ? paper(p.own, h('p', { class: 'paper-sign' }, `${p.name}, to ${p.name}`)) : h('p', { class: 'small' }, 'Did not write one in time.'),
      face(p.prophecy ?? ''),
      p.own && h('div', { class: 'verdict' },
        h('p', { role: 'status' }, others.length ? `${list(others.map(name))} will check on ${p.name} this year.` : `Nobody has promised to check on ${p.name} yet.`),
        voter && voter !== p.id && h('div', { class: 'row' }, button(mine ? 'I will not after all' : `I will check on ${p.name}`, () => send({ type: 'witness', id: c.id, voter, about: p.id, on: !mine }), { id: `check-${p.id}`, class: mine ? 'quiet' : '' }))),
      p.cards!.length > 0 && h('div', { class: 'others' }, h('h3', {}, `What ${p.name} was told to do`), h('ul', {}, ...p.cards!.map((k) => h('li', {}, k.text, h('small', {}, ` from ${name(k.author)}${k.verdict ? `, called ${k.verdict}` : ''}`))))));
  };
  const fresh = !c.trial && serverNow() - c.opensAt < 3 * 86_400_000;
  screen('opened', h('h1', {}, fresh ? `Happy New Year ${new Date(c.opensAt + 19_800_000).getUTCFullYear()}` : `The tin of ${c.year}`), h('p', {}, `Sealed on ${date(c.sealedAt)} by ${list(c.people.map((p) => p.name))}.`), asked, ...c.people.map(person));
}

//@@
// ---------------------------------------------------------------- start
if (tinId) visitTin();
else if (seat?.token && (!invited || invited === seat.room)) begin(seat);
else if (sent && hasServer) {
  // Straight in from the landing page, or back to the seat this phone already had there.
  const saved = read(localStorage);
  begin(saved?.room === sent.code && saved.name.toLowerCase() === sent.name.toLowerCase() ? saved : { room: sent.code, token: '', name: sent.name });
} else { seat = null; home(); }
