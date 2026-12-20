// Find the Grinch: the screens. One phone passed round, or a room where everyone uses their own.
// Both draw the same View; only who may press what is different.
import { codeFor } from '../../../shared/codes';
import { HOST_AWAY, MAX_PLAYERS } from '../../../shared/chrillion/protocol';
import { type Incoming, type Room, hasRooms, openRoom } from '../chrillion/room';
import { isElsewhere, sentHere } from '../join';
import { CLUES, CLUE_LENGTH, type Card, type Game, MAX_NAME, MAX_TABLE, MIN_PLAYERS, NEW, type Player, SCARVES, type View, accuse, addPlayer, cardOf, carryOn, deal, inOrder, load, look, maxGrinches, nameProblem, removePlayer, save, startVote, steal, tells, toLobby, viewOf } from './game';
import { startSnow } from './snow';
import { type SoundName, createSound } from './sound';
import { CHAT_LENGTH, type HostMessage, Table, newPad, unseal } from './table';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const ART = '/assets/grinch/';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const sound = createSound();
const safe = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const number = (n: number) => ['no', 'one', 'two', 'three'][n] ?? String(n);

// ---- Where we are
let game: Game | null = null; // one phone
let room: Room | null = null; // own phones
let table: Table | null = null; // own phones, and this one is the host
let view: View | null = null;
let card: Card | null = null; // own phones: this player's card
let sealed: Extract<HostMessage, { type: 'cards' }> | null = null;
let step = 0, pad = '', myName = '', hostName = '';
let ends = 0; // when the talking stops, by this phone's own clock

// ---- Things only this screen knows
let home: 'doors' | 'room' = 'doors';
let sure: ReturnType<typeof setTimeout> | undefined; // "Leave the room?" is showing
let typedCode = '', note = '', busy = false;
let holding = false; // one phone: the right person has it
let opened = false; // this box has been opened at least once
let peek = ''; // a second look while talking: '?' to choose who, or a player's id
let chosen = '';
let pulled = false; // the heads are off
let shown = '';
let timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, run: () => void) => { timers.push(setTimeout(run, ms)); };

const me = () => room?.id ?? '';
const isHost = () => !room || room.host;
const named = (id: string) => view?.players.find((p) => p.id === id)?.name ?? 'Someone';
const isDealt = () => Boolean(view?.players.find((p) => p.id === me())?.dealt);

// ---- Pictures
const scarf = (p: Player) => `<i class="scarf" style="--dye:${SCARVES[p.scarf]}"></i>`;
const img = (name: string, cls = '') => `<img class="${cls}" src="${ART}${name}.webp" alt="" draggable="false" />`;
const snowman = (p: Player, top = img('snowman-head', 'head')) => `<span class="snowman">${img('snowman-body')}${scarf(p)}${top}</span>`;

interface CrowdOptions { press?: string; not?: (p: Player) => boolean; say?: (p: Player) => string; remove?: boolean; lit?: string; top?: (p: Player) => string | undefined }
function crowd(players: Player[], o: CrowdOptions = {}) {
  const n = players.length, wide = n <= 5 ? n : Math.ceil(n / 2), narrow = n <= 4 ? n : n <= 6 ? 3 : 4;
  return `<ul class="crowd" style="--wide:${Math.max(wide, 3)};--narrow:${Math.max(narrow, 3)}">${players.map((p) => {
    const say = o.say?.(p) ?? '', inside = `${snowman(p, o.top?.(p))}<b>${safe(p.name)}</b>${say ? `<small>${say}</small>` : ''}`;
    const face = o.press && !o.not?.(p) ? `<button class="pick" type="button" data-do="${o.press}" data-id="${safe(p.id)}" aria-pressed="${chosen === p.id}">${inside}</button>` : `<span class="pick${o.press ? ' no' : ''}">${inside}</span>`;
    return `<li class="${p.away ? 'away' : ''}${o.lit === p.id ? ' lit' : ''}">${face}${o.remove ? `<button class="remove" type="button" data-do="remove" data-id="${safe(p.id)}" aria-label="Remove ${safe(p.name)}">×</button>` : ''}</li>`;
  }).join('')}</ul>`;
}
const secretBox = () => `<button class="box" type="button" id="box" aria-describedby="box-how"><span class="paper"><span id="paper"></span></span>${img('secret-box', 'base')}${img('secret-lid', 'lid')}</button>`;
/** Phones have their own sheet for sending a link. */
const shares = matchMedia('(pointer: coarse)').matches && 'share' in navigator;
const button = (what: string, text: string, cls = '', off = false) => `<button type="button" data-do="${what}" class="${cls}"${off ? ' disabled' : ''}>${text}</button>`;
const stepper = (label: string, what: string, value: string, down: boolean, up: boolean) => `<div class="stepper" role="group" aria-label="${label}"><span>${label}</span><button type="button" data-do="${what}-" aria-label="Fewer"${down ? '' : ' disabled'}>−</button><output>${value}</output><button type="button" data-do="${what}+" aria-label="More"${up ? '' : ' disabled'}>+</button></div>`;

// ---- The screens. Each returns the words, the picture and what you can do.
interface Screen { key: string; words: string; stage: string; acts: string; look?: string }
const heading = (text: string, lead = '') => `<h1 tabindex="-1">${text}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}`;

function homeScreen(): Screen {
  const grinch = `<div class="rascal">${img('grinch')}</div>`;
  if (home === 'room') {
    return {
      key: 'home-room', look: 'room', stage: grinch,
      words: `<h1 tabindex="-1">Play online</h1><p class="lead">For ${MIN_PLAYERS} to ${MAX_PLAYERS} of you, wherever you are. Type your clues, chat it out and vote in secret.</p>`,
      acts: `<form id="enter"><label for="name">Your name</label><input id="name" maxlength="${MAX_NAME}" autocomplete="nickname" value="${safe(myName)}" />
        ${typedCode ? '' : `<button type="button" data-do="open"${busy ? ' disabled' : ''}>Open a new room</button><p class="or">or join one</p>`}
        <label for="code">Room code</label><div class="row"><input id="code" class="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="FG····" value="${safe(typedCode)}" /><button type="submit" class="${typedCode ? '' : 'outline'}"${busy ? ' disabled' : ''}>Join</button></div>
        <p class="warn" role="alert">${safe(note)}</p>${button('doors', 'Back', 'link')}</form>`,
    };
  }
  const saved = load(localStorageOrNone());
  return {
    key: 'home', look: 'home', stage: grinch,
    words: '<h1 tabindex="-1" class="title">Find the Grinch</h1><p class="lead">Everyone gets the same secret word, except the Grinch in the snowman suit. Give a clue each, work out who’s bluffing, and pull off their head.</p>',
    acts: `<div class="doors">${saved ? button('carry', `Carry on with ${safe(saved.players[0].name)}${saved.players.length > 1 ? ' and the others' : ''}`) : ''}
      ${hasRooms ? button('rooms', 'Play online<small>Open a room and send the code</small>', saved ? 'outline' : '') : ''}${button('one', 'Pass one phone round<small>When you’re all in the same place</small>', saved || hasRooms ? 'outline' : '')}</div>
      <p class="warn" role="alert">${safe(note)}</p>${button('help', 'How it works', 'link')}`,
  };
}

function settings(v: View) {
  const most = maxGrinches(v.players.length);
  const typed = room ? `<div class="stepper either" role="group" aria-label="Clues"><span>Clues</span><button type="button" data-do="typed" aria-pressed="${v.typed}">Typed</button><button type="button" data-do="aloud" aria-pressed="${!v.typed}">Out loud</button></div>` : '';
  return `<div class="settings">${typed}${stepper('Grinches', 'grinches', String(Math.min(v.grinches, most)), v.grinches > 1, v.grinches < most)}${stepper('Talking time', 'minutes', v.minutes ? `${v.minutes} min` : 'No clock', v.minutes > 0, v.minutes < 10)}</div>`;
}
const missing = (v: View) => { const n = MIN_PLAYERS - v.players.filter((p) => !p.away).length; return n > 0 ? `${n} more ${n === 1 ? 'player' : 'players'} to start` : ''; };

function lobby(v: View): Screen {
  const short = missing(v);
  if (!room) {
    const full = v.players.length >= MAX_TABLE;
    return {
      key: 'setup', words: heading('Who’s playing?', 'Add everyone round the table. Each name gets a snowman.'), stage: v.players.length ? crowd(v.players, { remove: true }) : '<p class="empty">The garden’s empty. Type the first name.</p>',
      acts: `<form id="add"${full ? ' hidden' : ''}><label for="name">Name</label><div class="row"><input id="name" maxlength="${MAX_NAME}" autocomplete="off" autocapitalize="words" enterkeyhint="done" /><button type="submit" class="outline">Add</button></div></form>
        <p class="warn" role="alert">${safe(note)}</p>${settings(v)}${button('deal', short || 'Hand out the cards', '', Boolean(short))}`,
    };
  }
  return {
    key: 'lobby', words: `${heading('The room is open')}<p class="lead">Code <strong class="code-big">${room.code}</strong><br />Friends type it on the Plum Cake Club page, or open your link.</p>`,
    stage: crowd(v.players, { say: (p) => (p.id === me() ? 'You' : '') }),
    acts: `${button('copy', shares ? 'Send the link' : 'Copy the link', 'outline')}${isHost() ? `${settings(v)}${button('deal', short || 'Hand out the cards', '', Boolean(short))}` : `<p class="wait">Waiting for ${safe(hostName)} to start.</p>`}`,
  };
}

const rivals = (v: View) => (v.grinches > 1 ? ` There are ${number(v.grinches)} Grinches.` : '');
const how = '<p id="box-how" class="how">Press and hold the box. Let go to shut it.</p>';
function looking(v: View): Screen {
  const order = v.players.filter((p) => p.dealt), waiting = order.filter((p) => !v.looked.includes(p.id));
  if (!room) {
    const next = waiting[0] ?? order[0];
    if (!holding) return { key: `pass-${next.id}`, look: 'pass', words: heading(`Pass the phone to ${safe(next.name)}`, 'Everyone else, look away.'), stage: `<div class="one">${snowman(next)}</div>`, acts: button('holding', `I’m ${safe(next.name)}`) };
    return { key: `box-${next.id}`, look: 'box', words: heading(`For ${safe(next.name)} only`) + how, stage: secretBox(), acts: button('looked', waiting.length > 1 ? 'Done, pass it on' : 'Done, start talking', '', !opened) };
  }
  if (!isDealt()) return watching(v);
  if (!v.looked.includes(me())) return { key: 'box', look: 'box', words: heading('Peep into your box', `Keep your screen to yourself.${rivals(v)}`) + how, stage: secretBox(), acts: button('looked', 'I’ve got it', '', !opened) };
  const names = waiting.filter((p) => !p.away).map((p) => p.name);
  return {
    key: 'looked', words: heading('Think of a clue', 'One or two words. Not so plain that the Grinch guesses it.'), stage: crowd(order, { say: (p) => (v.looked.includes(p.id) ? 'Ready' : 'Peeping') }),
    acts: `<p class="wait">Waiting for ${safe(list(names))}.</p>${isHost() ? button('hurry', 'Start without waiting', 'link') : ''}`,
  };
}
const watching = (v: View): Screen => ({ key: 'watching', words: heading('You’re in next round', 'This one started without you. Watch for who looks shifty.'), stage: crowd(v.players.filter((p) => p.dealt)), acts: '' });

/** What somebody has typed so far, under their snowman. */
const said = (v: View, id: string) => v.clues.filter((c) => c.id === id).map((c) => (c.text ? `<q>${safe(c.text)}</q>` : '<i>No clue</i>')).join(' ');
const peeking = (): Screen => ({ key: `peek-${peek}`, look: 'box', words: heading(room ? 'Another look' : `For ${safe(named(peek))} only`) + how, stage: secretBox(), acts: button('unpeek', room && view!.phase === 'clue' ? 'Back to the clues' : 'Back to the talking') });

function clues(v: View): Screen {
  if (peek) return peeking();
  const order = inOrder(v.players.filter((p) => p.dealt), v.first), mine = v.turn === me(), lap = Math.floor(v.clues.length / order.length) + 1;
  const when = lap < CLUES ? 'First time round.' : 'Last time round.';
  return {
    key: mine ? 'clue-mine' : 'clue', look: 'clue', words: `<p class="clock" id="clock" role="timer"></p>${mine ? heading('Your clue', `${when} One or two words, and not the secret word itself.`) : heading(`${safe(named(v.turn))} is thinking`, `${when}${rivals(v)}`)}`,
    stage: crowd(order, { say: (p) => said(v, p.id) || (p.away ? 'Lost connection' : ''), lit: v.turn }),
    acts: `${mine ? `<form id="clue"><div class="row"><input id="clue-text" aria-label="Your clue" maxlength="${CLUE_LENGTH}" autocomplete="off" enterkeyhint="send" /><button type="submit">Send</button></div></form><p class="warn" role="alert">${safe(note)}</p>` : isHost() ? button('skip-turn', `Skip ${safe(named(v.turn))}`, 'link') : ''}${isDealt() ? button('look', 'Look at my card again', 'link') : ''}`,
  };
}

function talking(v: View): Screen {
  const order = v.players.filter((p) => p.dealt), from = inOrder(order, v.first);
  if (peek === '?') return { key: 'who', words: heading('Who wants another look?'), stage: crowd(order, { press: 'peek' }), acts: button('unpeek', 'Never mind', 'link') };
  if (peek) return peeking();
  const clock = v.minutes ? '<p class="clock" id="clock" role="timer"></p>' : '';
  return {
    key: 'talk', look: 'talk', words: `${clock}${v.typed ? heading('Who sounds wrong?', `Read the clues and chat it out.${rivals(v)}`) : heading(`${safe(named(v.first))} starts`, `${room ? 'Then follow the snowmen.' : 'Then go round to the left.'} One short clue each, twice round.${rivals(v)}`)}`,
    stage: crowd(from, { say: (p) => (p.away ? 'Lost connection' : said(v, p.id) || (p.id === v.first && !v.typed ? 'Starts' : '')) }),
    acts: `${isHost() ? button('vote', v.typed ? 'Vote now' : 'Time to decide') : `<p class="wait">${safe(hostName)} starts the vote when you’re done.</p>`}${!room || isDealt() ? button('look', room ? 'Look at my card again' : 'Someone forgot their card', 'link') : ''}`,
  };
}

function voting(v: View): Screen {
  const order = v.players.filter((p) => p.dealt);
  if (!room) {
    const out = game!.out, left = game!.culprits.length - out.length;
    return {
      key: `vote-${out.length}`, look: 'vote', words: heading('Who’s the Grinch?', `${left > 1 ? `Agree on a name. You have ${number(left)} goes.` : out.length ? 'One go left. Agree on a name.' : 'Agree on a name. You only get one go.'}`),
      stage: crowd(order, { press: 'choose', not: (p) => out.includes(p.id), top: (p) => (out.includes(p.id) ? img(game!.culprits.includes(p.id) ? 'grinch-mask' : 'snowman-cross', 'head') : undefined) }),
      acts: button('accuse', chosen ? `Pull off ${safe(named(chosen))}’s head` : 'Tap a snowman', '', !chosen),
    };
  }
  const mine = v.voted.includes(me()), tally = `${v.voted.length} of ${order.filter((p) => !p.away || v.voted.includes(p.id)).length} have voted`;
  const early = isHost() && v.voted.length && (mine || !isDealt()) ? button('count', 'Count the votes now', 'link') : '';
  if (mine || !isDealt()) return { key: 'voted', look: 'vote', words: heading(mine ? 'Your vote’s in' : 'They’re voting', `${tally}.`), stage: crowd(order, { say: (p) => (v.voted.includes(p.id) ? 'Voted' : p.away ? 'Lost connection' : '') }), acts: early };
  return {
    key: 'vote', look: 'vote', words: heading('Who’s the Grinch?', v.grinches > 1 ? `Vote for one. The top ${number(v.grinches)} lose their heads.` : 'Vote in secret. Most votes loses their head. If it’s a tie, nobody does.'),
    stage: crowd(order, { press: 'choose', not: (p) => p.id === me(), say: (p) => said(v, p.id) || (p.id === me() ? 'You' : '') }),
    acts: button('ballot', chosen ? `Vote for ${safe(named(chosen))}` : 'Tap a snowman', '', !chosen),
  };
}

function verdict(v: View): Screen {
  const on = isHost() ? button('on', v.last ? 'Carry on' : 'Try again') : `<p class="wait">Waiting for ${safe(hostName)}.</p>`;
  if (!v.latest.length) return { key: 'verdict', words: heading('You couldn’t agree', 'It’s a tie, so every head stays on. Somewhere in that row, the Grinch is trying not to laugh.'), stage: crowd(v.players.filter((p) => p.dealt)), acts: on };
  const heads = v.latest.map((id) => {
    const p = v.players.find((q) => q.id === id)!, green = v.green.includes(id);
    return `<li><span class="snowman ${green ? 'green' : 'real'}">${img('snowman-body')}${scarf(p)}${img(green ? 'grinch-mask' : 'snowman-cross', 'under')}${img('snowman-head', 'head')}</span>${v.latest.length > 1 ? `<b>${safe(p.name)}</b>` : ''}</li>`;
  }).join('');
  const names = list(v.latest.map(named)), got = v.green.map(named);
  const said = !pulled ? heading(`Is it ${safe(names)}?`)
    : got.length === v.latest.length ? heading(got.length > 1 ? `${safe(names)} are Grinches` : `${safe(names)} is ${v.grinches > 1 ? 'a' : 'the'} Grinch`, v.last ? 'But there’s one trick left.' : 'One caught. Keep going.')
    : got.length ? heading(`${safe(list(got))} ${got.length > 1 ? 'are Grinches' : 'is a Grinch'}`, `${safe(list(v.latest.filter((id) => !v.green.includes(id)).map(named)))} would like their head back.`)
    : heading(v.latest.length > 1 ? 'All real snowmen' : `${safe(names)} is a real snowman`, v.last ? 'And not pleased about it.' : 'And not pleased about it. You have another go.');
  return { key: pulled ? 'verdict-off' : 'verdict', look: 'verdict', words: said, stage: `<ul class="heads${pulled ? ' off' : ''}">${heads}</ul>`, acts: pulled ? on : '' };
}

function stealing(v: View): Screen {
  const who = room ? v.green : game!.culprits.filter((id) => game!.out.includes(id)), names = safe(list(who.map(named))), mine = !room || who.includes(me());
  const stage = `<div class="one peeking">${snowman(v.players.find((p) => p.id === who[0])!, img('grinch-mask', 'head'))}</div>`;
  if (!mine) return { key: 'steal', look: 'steal', words: heading(`${names} ${who.length > 1 ? 'have' : 'has'} one last trick`, 'They’re picking the secret word out of eight. If they’re right, they steal 2 points. Don’t give it away.'), stage, acts: isHost() && who.every((id) => v.players.find((p) => p.id === id)?.away) ? button('skip', 'They’ve gone, so skip it') : '' };
  return {
    key: 'steal', look: 'steal', words: heading('What was the word?', room ? 'You’re caught, but name the secret word and you steal 2 points.' : `Give the phone to ${names}. Name the secret word and steal 2 points. Everyone else, not a sound.`), stage,
    acts: `<div class="options">${v.options.map((w) => `<button type="button" class="outline" data-do="choose" data-id="${safe(w)}" aria-pressed="${chosen === w}">${safe(w)}</button>`).join('')}</div>${button('steal', chosen ? `It’s ${safe(chosen)}` : 'Pick a word', '', !chosen)}`,
  };
}

function scores(v: View): Screen {
  const got = v.culprits.filter((id) => v.latest.includes(id) || game?.out.includes(id)), free = v.culprits.filter((id) => !got.includes(id));
  const stole = got.length > 0 && v.pick === v.word, many = v.culprits.length > 1;
  const title = !got.length ? (many ? 'The Grinches got away' : 'The Grinch got away') : free.length ? (v.culprits.length === 2 ? 'One caught, one on the run' : 'Some caught, some on the run') : stole ? 'Caught, but they knew the word' : many ? 'You caught them all' : 'You caught the Grinch';
  const guess = got.length && v.pick && !stole ? ` ${safe(list(got.map(named)))} said ${safe(v.pick)}.` : '';
  const short = missing(v), rows = [...v.players].sort((a, b) => b.points - a.points);
  return {
    key: 'scores', look: 'scores', words: `${heading(title)}<p class="lead">The word was <strong>${safe(v.word)}</strong>.${guess}<br />${safe(list(v.culprits.map(named)))} ${many ? 'were the Grinches' : 'was the Grinch'}.</p>`,
    stage: `<ol class="scores">${rows.map((p) => {
      const suspect = v.votes[p.id], small = v.culprits.includes(p.id) ? (got.includes(p.id) ? 'Grinch, caught' : 'Grinch, got away') : suspect ? `Voted for ${safe(named(suspect))}` : p.dealt ? '' : 'In next round';
      return `<li class="${p.away ? 'away' : ''}"><span class="face">${v.culprits.includes(p.id) ? img('grinch-mask') : `${scarf(p)}${img('snowman-head')}`}</span><span class="who"><b>${safe(p.name)}</b>${small ? `<small>${small}</small>` : ''}</span><span class="gain">${v.gained[p.id] ? `+${v.gained[p.id]}` : ''}</span><strong>${p.points}</strong></li>`;
    }).join('')}</ol>`,
    acts: isHost() ? `${button('deal', short || 'Next round', '', Boolean(short))}${button('again', 'New game', 'link')}` : `<p class="wait">Waiting for ${safe(hostName)} to start the next round.</p>`,
  };
}

const SCREENS = { lobby, look: looking, clue: clues, talk: talking, vote: voting, verdict, steal: stealing, scores };

// ---- Drawing
function localStorageOrNone(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try { return localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; }
}
const last: Record<string, string> = {};
/** Only what changed is replaced, so a held box or a half-typed name survives somebody else's news. */
function put(id: 'words' | 'stage' | 'acts', html: string) {
  if (last[id] === html) return;
  const focus = document.activeElement as HTMLElement | null, inside = focus && $(id).contains(focus), { do: what, id: which } = inside ? focus.dataset : {};
  const typed = inside && focus instanceof HTMLInputElement ? { id: focus.id, value: focus.value } : null;
  last[id] = html;
  $(id).innerHTML = html;
  if (typed) { const field = document.getElementById(typed.id) as HTMLInputElement | null; if (field) { field.value = typed.value; field.focus({ preventScroll: true }); } }
  else if (what) [...$(id).querySelectorAll<HTMLElement>(`[data-do="${what}"]`)].find((b) => b.dataset.id === which)?.focus({ preventScroll: true });
}
function draw() {
  if (game) view = viewOf(game, Date.now());
  const s = view ? SCREENS[view.phase](view) : homeScreen();
  if (room && view && ['clue', 'talk', 'vote', 'verdict', 'steal'].includes(view.phase) && !isDealt()) s.acts += '<p class="wait">You’re in from the next round.</p>';
  const turned = s.key !== shown, first = shown === '';
  if (turned) { shut(true); delete last.stage; }
  shown = s.key;
  document.body.dataset.screen = s.look ?? s.key;
  document.body.classList.toggle('choosing', Boolean(chosen));
  put('words', s.words); put('stage', s.stage); put('acts', s.acts);
  $('chat').hidden = !(room && view?.typed && ['lobby', 'talk', 'scores'].includes(view.phase) && !peek);
  $('leave').hidden = !view;
  $('tag').hidden = !view || Boolean(sure);
  $('tag').innerHTML = !view ? '' : room ? `<span class="word">Room </span>${room.code}` : view.round ? `Round ${view.round}` : '';
  sound.quieten(Boolean(view) && view!.phase !== 'lobby' && view!.phase !== 'scores');
  if (turned && !first) { scrollTo(0, 0); if (s.key === 'clue-mine') $('clue-text').focus({ preventScroll: true }); else if (s.key !== 'setup') $('words').querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }); }
  tick();
}

/** Something happened in the game: forget what belonged to the last screen, and make the right noise. */
let before = '';
function changed() {
  if (!view) return;
  const now = `${view.round}${view.phase}${view.latest}${view.phase === 'clue' ? view.clues.length : ''}`, phase = `${view.round}${view.phase}`;
  if (now === before) return draw();
  const newPhase = !before.startsWith(phase), mine = view.phase === 'clue' && view.turn === me();
  before = now;
  ends = view.left ? Date.now() + view.left : 0;
  document.title = mine ? 'Your clue! Find the Grinch' : 'Find the Grinch';
  if (view.phase === 'clue' && !newPhase && !mine) { note = ''; play('pop'); return draw(); } // somebody else's turn: leave an open box alone
  if (mine) { play('start'); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60); }
  timers.forEach(clearTimeout); timers = [];
  chosen = ''; peek = ''; holding = false; opened = false; pulled = false; note = '';
  if (view.phase === 'talk') play('start');
  if (view.phase === 'scores') { const free = view.culprits.filter((id) => !view!.gained[id]).length; play(free === view.culprits.length ? 'cheer' : 'away'); }
  if (view.phase === 'verdict' && view.latest.length) {
    if (!calm.matches) play('roll');
    later(calm.matches ? 900 : 1700, () => { pulled = true; play(view!.green.length ? 'green' : 'snow'); draw(); });
  }
  draw();
}
const play = (name: SoundName) => sound.play(name);
function update(next: Game | null) {
  if (next === game) return;
  game = next;
  save(localStorageOrNone(), game);
  if (game) { view = viewOf(game, Date.now()); changed(); }
}

let ticked = -1;
function tick() {
  const clock = document.getElementById('clock');
  if (!clock) { ticked = -1; return; }
  const left = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
  if (left === ticked && clock.textContent) return;
  if (ticked > 0 && left === 0 && view?.phase === 'talk') play('time'); else if (left <= 5 && left > 0 && ticked > left) play('tick');
  ticked = left;
  clock.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Time’s up';
  clock.classList.toggle('low', left <= 20);
}
setInterval(tick, 250);

// ---- The box. The secret is only in the page while a finger holds the lid up.
let shutting: ReturnType<typeof setTimeout> | undefined;
const myCard = () => (game ? cardOf(game, peek && peek !== '?' ? peek : (view!.players.filter((p) => p.dealt && !view!.looked.includes(p.id))[0]?.id ?? '')) : card);
function open() {
  const box = document.getElementById('box'), c = myCard();
  if (!box || !c || box.classList.contains('open')) return;
  clearTimeout(shutting);
  // The same three lines either way, so a glance from across the table says nothing.
  $('paper').innerHTML = `<small>${c.grinch ? 'Your secret job' : 'The secret word'}</small><b>${c.grinch ? 'You’re the Grinch' : safe(c.word)}</b><small>${safe(c.hint)}</small>`;
  box.classList.add('open');
  play('lid');
  if (!opened) { opened = true; $('acts').querySelector<HTMLButtonElement>('[data-do="looked"]')?.removeAttribute('disabled'); last.acts = ''; }
}
function shut(now = false) {
  const box = document.getElementById('box');
  if (!box?.classList.contains('open')) return;
  box.classList.remove('open');
  const empty = () => { const paper = document.getElementById('paper'); if (paper) paper.textContent = ''; };
  clearTimeout(shutting);
  if (now) empty(); else shutting = setTimeout(empty, 260);
}
document.addEventListener('pointerdown', (e) => {
  sound.wake();
  const box = (e.target as Element).closest?.('#box');
  if (box && e.button === 0) { box.setPointerCapture(e.pointerId); open(); }
});
for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) document.addEventListener(end, () => shut());
document.addEventListener('keydown', (e) => { sound.wake(); if ((e.key === ' ' || e.key === 'Enter') && (e.target as Element).id === 'box') { e.preventDefault(); open(); } });
document.addEventListener('keyup', () => shut());
document.addEventListener('contextmenu', (e) => { if ((e.target as Element).closest?.('#box')) e.preventDefault(); });
addEventListener('blur', () => shut(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) shut(true); else void stayAwake(); });

// ---- Own phones
async function enter(code?: string) {
  if (busy) return;
  myName = $<HTMLInputElement>('name').value.trim();
  if (!myName) { note = 'Type your name first.'; draw(); $('name').focus(); return; }
  busy = true; note = ''; draw();
  try {
    pad = newPad();
    room = await openRoom(myName, code, hear, lost, 'grinch');
    step = 0;
    if (room.host) {
      hostName = myName;
      table = new Table(room.id, myName, (m) => {
        room?.send(m);
        if (m.type === 'chat') heard(m.id, m.text);
        if (m.type !== 'state') return;
        view = m.view; card = cardOf(table?.game ?? NEW, me()); changed();
      });
      table.tell();
    } else room.send({ type: 'hello', pad });
    history.replaceState(null, '', location.pathname);
    play('pop');
    void stayAwake();
  } catch (problem) { note = (problem as Error).message; }
  busy = false;
  draw();
}
function hear(m: Incoming) {
  if (table) {
    if (m.type === 'arrived') { table.arrive(String(m.id), String(m.name)); play('pop'); }
    else if (m.type === 'left' && !m.from) table.leave(String(m.id));
    else if (m.type === 'members' && !m.from && Array.isArray(m.ids)) table.resume(m.ids.map(String));
    else if (m.from) table.receive(m.from, m);
  } else if (m.type === 'closed') leave('The host closed the room.');
  else if (m.type === 'waiting') wait(true);
  else if (m.type === 'chat') heard(String(m.id), String(m.text));
  else if (m.type === 'cards') { sealed = m as unknown as NonNullable<typeof sealed>; openCard(); if (view) draw(); }
  else if (m.type === 'state') {
    const s = m as unknown as Extract<HostMessage, { type: 'state' }>;
    wait(false);
    if (s.step <= step || !room) return; // overtaken by newer news
    step = s.step; view = s.view;
    hostName = view.players[0]?.name ?? 'the host';
    openCard();
    changed();
  }
}
function openCard() {
  const mine = room && sealed?.cards[room.id];
  card = mine && sealed!.round === view?.round ? unseal(mine, pad, sealed!.round) : null;
}
function heard(id: string, text: string) {
  const line = document.createElement('li'), who = document.createElement('b');
  who.textContent = id === me() ? 'You' : named(id);
  line.append(who, ` ${text}`);
  const log = $('log');
  log.append(line);
  while (log.children.length > 60) log.firstChild!.remove();
  log.scrollTop = log.scrollHeight;
  if (id !== me()) play('pop');
}
/** The host's phone went to sleep: give it two minutes. */
let waiting: ReturnType<typeof setTimeout> | undefined;
function wait(on: boolean) {
  clearTimeout(waiting);
  $('lost').textContent = on ? `${hostName} lost the connection. Waiting for them to come back.` : 'The connection dropped. Getting you back in.';
  $('lost').hidden = !on;
  if (on) waiting = setTimeout(() => leave('The host didn’t come back, so the room has closed.'), HOST_AWAY);
}
/** A phone that slept or changed network gets its own seat back. The host's room waits for them on the relay. */
async function lost() {
  const old = room;
  if (!old) return;
  wait(false);
  $('lost').hidden = false;
  for (let i = 0; i < 9 && room === old; i++) {
    await new Promise((r) => { setTimeout(r, i ? 2000 : 300); });
    if (room !== old) return;
    try {
      const next = await openRoom(myName, old.code, hear, lost, 'grinch', old.key);
      if (room !== old) { next.close(); return; }
      room = next;
      if (next.host) next.id = old.id; // the game still knows the host by the first one
      else { step = 0; next.send({ type: 'back', was: old.id, pad }); }
      $('lost').hidden = true;
      return;
    } catch { /* the next try */ }
  }
  if (room === old) leave('The connection to the room was lost.');
}
function leave(why = '') {
  const was = room;
  if (was && !was.host) was.send({ type: 'bye' });
  table?.stop();
  room = null; table = null; was?.close();
  game = null; view = null; card = null; sealed = null; $('log').textContent = ''; document.title = 'Find the Grinch'; before = ''; chosen = ''; peek = ''; pulled = false; step = 0;
  timers.forEach(clearTimeout); timers = [];
  home = 'doors'; typedCode = ''; note = why;
  wait(false);
  draw();
}
let lock: { release(): Promise<void> } | null = null;
/** A sleeping phone loses its connection, and everyone is looking up, not at the screen. */
async function stayAwake() { if (!view && !room) return; try { lock = await navigator.wakeLock?.request('screen') ?? lock; } catch { /* not allowed on low battery */ } }

async function copyLink() {
  const link = `${location.origin}/grinch/?join=${room!.code}`, b = $('acts').querySelector('[data-do="copy"]')!;
  if (shares) { try { await navigator.share({ title: 'Find the Grinch', text: `Join my room: ${room!.code}`, url: link }); } catch { /* they changed their mind */ } return; }
  try { await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } catch { b.textContent = link; }
  setTimeout(() => { if (b.isConnected) b.textContent = 'Copy the link'; }, 4000);
}

// ---- Buttons
const setting = (grinches: number, minutes: number) => {
  const v = view!;
  if (table) table.settings(v.grinches + grinches, v.minutes + minutes);
  else if (game) update({ ...game, grinches: Math.max(1, Math.min(game.grinches + grinches, maxGrinches(game.players.length))), minutes: Math.max(0, Math.min(10, game.minutes + minutes)) });
};
const DO: Record<string, (id: string) => void> = {
  one: () => { note = ''; update({ ...NEW }); $('name').focus(); },
  carry: () => { const saved = load(localStorageOrNone()); if (saved) update(saved); },
  rooms: () => { home = 'room'; note = ''; draw(); $('name').focus(); },
  doors: () => { home = 'doors'; typedCode = ''; note = ''; draw(); },
  help: () => $<HTMLDialogElement>('help').showModal(),
  open: () => void enter(),
  copy: () => void copyLink(),
  remove: (id) => { note = ''; update(removePlayer(game!, id)); },
  'grinches-': () => setting(-1, 0), 'grinches+': () => setting(1, 0), 'minutes-': () => setting(0, -1), 'minutes+': () => setting(0, 1),
  deal: () => { if (table) table.start(); else update(deal(game!)); },
  holding: () => { holding = true; opened = false; draw(); },
  looked: () => {
    if (table) table.looked();
    else if (room) room.send({ type: 'looked', round: view!.round });
    else { const next = view!.players.find((p) => p.dealt && !view!.looked.includes(p.id))!; holding = false; opened = false; shut(true); update(look(game!, next.id, Date.now())); }
  },
  hurry: () => table?.hurry(),
  'skip-turn': () => table?.timeUp(),
  typed: () => { const v = view!; table?.settings(v.grinches, v.minutes, true); },
  aloud: () => { const v = view!; table?.settings(v.grinches, v.minutes, false); },
  look: () => { peek = room ? me() : '?'; draw(); },
  peek: (id) => { peek = id; draw(); },
  unpeek: () => { peek = ''; draw(); },
  vote: () => { if (table) table.vote(); else update(startVote(game!)); },
  choose: (id) => { chosen = chosen === id ? '' : id; draw(); },
  accuse: () => update(accuse(game!, chosen)),
  ballot: () => { if (table) table.ballot(me(), chosen); else room?.send({ type: 'vote', round: view!.round, suspect: chosen }); },
  count: () => table?.count(),
  on: () => { if (table) table.carryOn(); else update(carryOn(game!)); },
  steal: () => { if (table) table.steal(chosen); else if (room) room.send({ type: 'steal', round: view!.round, pick: chosen }); else update(steal(game!, chosen)); },
  skip: () => table?.steal(''),
  again: () => { if (table) table.again(); else update(toLobby(game!)); },
};
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button[data-do]');
  if (!b || b.disabled) return;
  if (!['deal', 'on', 'accuse'].includes(b.dataset.do!)) play('tap');
  DO[b.dataset.do!]?.(b.dataset.id ?? '');
});
document.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement;
  if (form.id === 'add') {
    e.preventDefault();
    const field = $<HTMLInputElement>('name'), name = field.value;
    note = nameProblem(game!, name);
    if (note) { draw(); $('name').focus(); return; }
    field.value = '';
    play('pop');
    update(addPlayer(game!, crypto.getRandomValues(new Uint32Array(1))[0].toString(36), name));
    $('name').focus();
  } else if (form.id === 'clue' || form.id === 'say') {
    e.preventDefault();
    const field = form.querySelector('input')!, text = field.value.trim(), chat = form.id === 'say';
    if (!text) return;
    if (card && !card.grinch && view!.phase !== 'scores' && view!.phase !== 'lobby' && tells(text, card.word)) {
      if (chat) { field.setCustomValidity('That gives the secret word away.'); field.reportValidity(); } else { note = 'That gives the secret word away. Try another clue.'; draw(); }
      return;
    }
    field.value = '';
    if (chat) { if (table) table.chat(me(), text); else room?.send({ type: 'chat', text }); }
    else if (table) table.clue(me(), text); else room?.send({ type: 'clue', round: view!.round, text });
  } else if (form.id === 'enter') {
    e.preventDefault();
    const typed = $<HTMLInputElement>('code').value, name = $<HTMLInputElement>('name').value.trim(), code = codeFor('grinch', typed);
    if (!name) { void enter(''); return; }
    if (isElsewhere('grinch', typed, name)) return;
    if (!code) { myName = name; note = 'That’s not a room code. Find the Grinch codes are six letters and start with FG.'; draw(); $('code').focus(); return; }
    typedCode = code;
    void enter(code);
  }
});

$('say').addEventListener('input', (e) => (e.target as HTMLInputElement).setCustomValidity(''));
$<HTMLInputElement>('say-text').maxLength = CHAT_LENGTH;
$('leave').addEventListener('click', () => {
  const b = $('leave');
  if (room && !sure) { b.textContent = room.host ? 'Close the room?' : 'Leave the room?'; sure = setTimeout(() => { sure = undefined; b.textContent = 'Leave'; draw(); }, 4000); draw(); return; }
  clearTimeout(sure); sure = undefined; b.textContent = 'Leave';
  leave();
});
$('sound').addEventListener('click', () => $('sound').setAttribute('aria-pressed', String(sound.toggle())));
$('sound').setAttribute('aria-pressed', String(sound.on));
addEventListener('pagehide', () => { void lock?.release(); if (room) leave('You left the room.'); });

for (const name of ['snowman-body', 'snowman-scarf', 'snowman-head', 'snowman-cross', 'grinch-mask', 'secret-box', 'secret-lid']) new Image().src = `${ART}${name}.webp`; // ready before they are needed
startSnow($('snow') as HTMLCanvasElement, calm);
const sent = sentHere('grinch'), invited = codeFor('grinch', new URLSearchParams(location.search).get('join') ?? '');
if (hasRooms && (sent || invited)) { home = 'room'; typedCode = sent?.code ?? invited!; myName = sent?.name ?? ''; }
draw();
if (hasRooms && sent) void enter(sent.code);
