// Christmas Friend's page. It shows the View the server sends, which never holds more than this person may know.
import { codeFor, roomPart, withGame } from '../../../shared/codes';
import { blocked, forced } from '../../../shared/friend/draw';
import { CURRENCIES, KEEP_DAYS, MIN_PEOPLE, type Ask, type Progress, type View } from '../../../shared/friend/protocol';
import { startSnow } from '../grinch/snow';
import { isElsewhere, sentHere } from '../join';
import { ask, forget, remember, seats, type Seat } from './net';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ART = '/assets/friend/';
const DYES = ['#c8352f', '#4b8f58', '#e6ac3c', '#4a8fbd', '#9a5bb0', '#e07f35', '#38a094', '#cf5f8d', '#92a544', '#6675c4'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const finger = matchMedia('(pointer: coarse)').matches;

const names = (list: string[]) => new Intl.ListFormat('en-GB').format(list);
const money = (v: { amount: number; currency: string }) => new Intl.NumberFormat(v.currency === 'INR' ? 'en-IN' : 'en-GB', { style: 'currency', currency: v.currency, maximumFractionDigits: 0 }).format(v.amount);
const date = (day: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
const dye = (id: string) => DYES[(Number(id.slice(1)) - 1) % DYES.length];
const stocking = (id: string, letter = false) => `<span class="stocking" aria-hidden="true" style="--dye: ${dye(id)}"><i></i>${letter ? '<b></b>' : ''}<img src="${ART}stocking-trim.webp" alt="" /></span>`;

let seat: Seat | null = null;
let view: View | null = null;
/** The tag is out of the stocking. Never remembered: someone else may pick up this phone. */
let shown = false;
let wishTouched = false;

// ------------------------------------------------------------------ small helpers
const drawn = new Map<HTMLElement, string>();
/** Changes the page only where it is different, so that focus and animations survive the next look at the server. */
function put(el: HTMLElement, html: string) {
  el.hidden = !html;
  if (drawn.get(el) === html) return;
  drawn.set(el, html);
  const had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.do : undefined;
  el.innerHTML = html;
  if (had) el.querySelector<HTMLElement>(`[data-do="${had}"]`)?.focus();
}
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(text: string) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}
/** The phone's own share sheet, or the clipboard on a computer. */
async function send(text: string, url: string, copied: string) {
  if (finger && navigator.share) { try { await navigator.share({ text, url }); } catch { /* they closed it */ } return; }
  try { await navigator.clipboard.writeText(text ? `${text} ${url}` : url); toast(copied); } catch { window.prompt('Copy this:', `${text} ${url}`.trim()); }
}
const groupLink = () => `${location.origin}/friend/?join=${withGame('friend', seat!.room)}`;
const ownLink = () => `${location.origin}/friend/#${withGame('friend', seat!.room)}.${seat!.token}`;

type Screen = 'home' | 'start' | 'join' | 'group';
function go(screen: Screen) {
  document.body.dataset.screen = screen;
  $('front').hidden = screen === 'group';
  $('group').hidden = screen !== 'group';
  $('all').hidden = screen !== 'group';
  for (const s of document.querySelectorAll<HTMLElement>('#front > section')) s.hidden = s.dataset.screen !== screen;
  if (screen === 'home') {
    const mine = seats();
    $('mine').hidden = !mine.length;
    $('groups').innerHTML = mine.map((s) => `<li><button class="link" data-room="${esc(s.room)}">${esc(s.title)}</button></li>`).join('');
  }
  scrollTo(0, 0);
  document.querySelector<HTMLElement>(screen === 'group' ? '#title' : `section[data-screen="${screen}"] h1`)?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ talking to the server
let sent = 0, heard = 0, timer: ReturnType<typeof setTimeout> | undefined;

/** Asks for something as the person in this seat, and shows the answer. Returns what went wrong, or ''. */
async function act(what: Ask): Promise<string> {
  const here = seat, n = ++sent;
  if (!here) return '';
  try {
    const a = await ask(what, here);
    $('lost').hidden = true;
    if (seat !== here) return '';
    if (!a.ok) {
      if (a.gone) { forget(here.room); seat = null; view = null; go('home'); toast(what.do === 'leave' ? 'You’re out of the group, and your wishlist and address are deleted.' : a.reason); return ''; }
      return a.reason;
    }
    if (a.view && n > heard) { heard = n; show(a.view); }
    return '';
  } catch {
    $('lost').hidden = seat !== here;
    return 'That didn’t reach the server. Check your connection and try again.';
  }
}
/** Looks for news while the page is in front: often while people are arriving, now and then afterwards. */
function watch() {
  clearTimeout(timer);
  if (!seat || document.hidden) return;
  timer = setTimeout(async () => { await act({ do: 'look' }); watch(); }, view?.stage === 'gather' ? 4000 : 12_000);
}
document.addEventListener('visibilitychange', () => { if (seat && !document.hidden) void act({ do: 'look' }).then(watch); });

async function open(s: Seat) {
  seat = s; view = null; shown = false; wishTouched = false; heard = sent;
  drawn.clear();
  const wrong = await act({ do: 'look' });
  if (view) { go('group'); watch(); } else if (seat) { seat = null; go('home'); toast(wrong); }
}
function sitDown(token: string, first: View) {
  seat = { room: first.room, token, title: first.title };
  heard = ++sent; shown = false; wishTouched = false;
  drawn.clear();
  view = null;
  show(first);
  go('group');
  watch();
}

// ------------------------------------------------------------------ the group's page
function show(v: View) {
  const before = view;
  view = v;
  if (seat && (seat.title !== v.title || !before)) { seat.title = v.title; remember(seat); }
  const me = v.people.find((p) => p.id === v.you), boss = v.organiser === v.you, waits = !me;
  const organiser = v.people.find((p) => p.id === v.organiser)?.name ?? 'the organiser';
  document.title = `${v.title}: Christmas Friend`;
  $('title').textContent = v.title;
  $('plan-text').textContent = `Spend about ${money(v)}. ${v.stage === 'open' ? 'Gift day was' : 'Gift day is'} ${date(v.day)}.`;

  const fresh = v.lately && localStorage.getItem('friend-read') !== `${v.room}${v.lately.at}` ? v.lately : null;
  put($('notice'), !fresh || waits || v.stage === 'open' ? '' : `<p>${esc(fresh.name)} has dropped out. ${fresh.redraw
    ? `The names have to be drawn again${boss ? '' : `, and ${esc(organiser)} will do that`}. Hold off buying until then.`
    : 'Look in your stocking again, because your person may have changed.'}</p><button class="link" data-do="read">Got it</button>`);

  put($('line'), v.people.map((p) => `<li>${stocking(p.id, p.hasWish)}<span class="who">${esc(p.name)}</span>${p.id === v.you ? '<span class="you">You</span>' : ''}<span class="sr-only">${p.hasWish ? 'Wishlist written' : 'No wishlist yet'}</span></li>`).join(''));
  const without = v.people.filter((p) => !p.hasWish).map((p) => (p.id === v.you ? 'you' : p.name));
  $('line-note').textContent = v.stage === 'open' ? '' : !without.length ? 'Every wishlist is written.'
    : without.length === v.people.length ? 'A letter appears in a stocking when that person has written a wishlist.' : `Still waiting for a wishlist from ${names(without)}.`;
  if (before && before.stage === 'gather' && v.stage === 'drawn') {
    $('line').classList.add('shake');
    setTimeout(() => $('line').classList.remove('shake'), 1400);
    toast('The names are drawn.');
    if (!$('friend').contains(document.activeElement)) requestAnimationFrame(() => $('title').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }));
  }

  drawFriend(v);
  drawParcel(v);
  put($('list'), !v.list ? '' : `<h2>Who gave to whom</h2><ul class="chain">${v.list.map((x, i) => `<li>${stocking(v.people[i].id)}<span><strong>${esc(x.from)}</strong> gave to <strong>${esc(x.to)}</strong></span></li>`).join('')}</ul>`);

  $('wish-box').hidden = v.stage === 'open';
  if (!wishTouched) { wish('wish').value = v.wish; wish('address').value = v.address; }

  put($('waiting'), boss && v.stage !== 'open' ? v.waiting.map((p) => `<div><h2>${esc(p.name)} would like to join</h2><p>The names are already drawn. If you let ${esc(p.name)} in, one other person gets someone new. You won’t be told who.</p><div class="row"><button data-do="admit" data-id="${p.id}">Let ${esc(p.name)} in</button><button class="link" data-do="refuse" data-id="${p.id}">Turn away</button></div></div>`).join('') : '');
  drawRun(v, boss, waits, organiser);
  drawApart(v, boss);

  put($('more'), `<h2>Coming back later</h2><p>This browser remembers you. To open your page on another phone, use your own link. It shows who you have, so don’t send it to anyone else.</p>
    <button class="outline" data-do="own">${finger && navigator.share !== undefined ? 'Save my link' : 'Copy my link'}</button>
    ${boss && v.stage !== 'open' ? `<button class="link" data-do="plan">Change the budget or the day</button>${v.people.length > 1 ? `<button class="link" data-do="drop">${v.stage === 'gather' ? 'Take someone out' : 'Someone has dropped out'}</button>` : ''}` : ''}
    ${v.stage === 'open' ? '' : '<button class="link" data-do="leave">I can’t take part any more</button>'}
    <p class="small">Everything here, addresses included, is deleted ${KEEP_DAYS} days after the gift day.</p>`);
}

function drawFriend(v: View) {
  const f = v.friend;
  $('friend').classList.toggle('shown', shown && Boolean(f));
  if (!f) { put($('friend'), ''); return; }
  const steps: [Progress, string][] = [['none', 'Not yet'], ['bought', 'Bought'], ['posted', 'Posted']];
  const inside = !shown ? `<div class="closed"><h2>Someone’s name is in your stocking</h2><p>Check nobody is looking over your shoulder.</p><button data-do="show">See who I have</button></div>`
    : `<div class="tag"><div>${f.isNew && v.stage !== 'open' ? '<p><strong>You have someone new.</strong></p>' : ''}<p>${v.stage === 'open' ? 'You gave to' : 'You’re buying for'}</p><h2>${esc(f.name)}</h2></div>
        <div><h3>What they’d like</h3><p>${f.wish ? esc(f.wish) : 'Nothing written yet. It will appear here when they do.'}</p></div>
        <div><h3>Where to post it</h3><p>${f.address ? esc(f.address) : 'No address yet.'}</p>${f.address ? '<button class="link" data-do="address">Copy the address</button>' : ''}</div>
        <button class="link" data-do="hide">Put the tag back</button></div>`;
  const after = v.stage === 'open' || !shown ? '' : `<div class="after"><h2>How’s it going?</h2><div class="steps" role="group" aria-label="Your present for ${esc(f.name)}">${steps.map(([p, label]) => `<button data-do="progress-${p}" aria-pressed="${v.progress === p}">${label}</button>`).join('')}</div>
      <p class="small">${f.arrived ? `${esc(f.name)} says it has arrived.` : `${esc(f.name)} is told when it’s posted, but not by whom.`}</p></div>`;
  put($('friend'), stocking(v.you) + inside + after);
}

function drawParcel(v: View) {
  const p = v.parcel;
  $('parcel').classList.toggle('away', Boolean(p && !p.posted && !p.arrived));
  const from = v.list?.find((x) => x.to === v.people.find((q) => q.id === v.you)?.name)?.from;
  put($('parcel'), !p ? '' : `<img src="${ART}parcel.webp" alt="" /><div><h2>${from ? `Your present was from ${esc(from)}` : 'Your present'}</h2>
    ${from ? '' : `<p>${p.arrived ? 'It’s here. No opening it before the day.' : p.posted ? 'It’s in the post.' : 'Not posted yet.'}</p>${p.arrived ? '<button class="link" data-do="not-here">It isn’t here after all</button>' : p.posted ? '<button class="outline" data-do="here">It has arrived</button>' : ''}`}</div>`);
}

let checked = { key: '', text: '', stuck: false };
/** What is wrong with the pairs kept apart, in words. */
function trouble(v: View) {
  const ids = v.people.map((p) => p.id), apart = v.apart ?? [], key = JSON.stringify([v.people.map((p) => [p.id, p.name]), apart]);
  if (checked.key === key) return checked;
  const name = (id: string) => v.people.find((p) => p.id === id)!.name, jam = ids.length >= MIN_PEOPLE ? blocked(ids, apart) : null;
  let text = '';
  if (jam) {
    const who = names(jam.givers.map(name));
    text = jam.receivers.length ? `${who} can only draw ${names(jam.receivers.map(name))} between them, so the draw can’t work. Take one pair off the list.` : `There’s nobody left for ${who} to draw. Take one pair off the list.`;
  } else if (ids.length === 3) text = 'With three people, everyone can work out who has whom. It takes four or more to keep the secret.';
  else if (ids.length > 3) {
    const sure = forced(ids, apart);
    if (sure.length) text = `${names(sure.map(([g, r]) => `${name(g)} can only draw ${name(r)}`))}, so that won’t be a secret. Take one pair off the list, or invite someone else.`;
  }
  return (checked = { key, text, stuck: Boolean(jam) });
}

function drawRun(v: View, boss: boolean, waits: boolean, organiser: string) {
  const invite = `<p>Code <span class="code-big">${withGame('friend', v.room)}</span></p><p>Friends type it on the Plum Cake Club page, or open your link.</p><button class="outline" data-do="invite">${finger ? 'Send the invite' : 'Copy the invite'}</button>`;
  if (v.stage === 'open') return put($('run'), '');
  if (waits) return put($('run'), `<h2>You’re nearly in</h2><p>The names were drawn before you came, so ${esc(organiser)} has to let you in. Write your wishlist while you wait.</p>`);
  if (v.stage === 'drawn') {
    const t = v.tally!, n = v.people.length;
    return put($('run'), `<h2>${t.posted === n ? 'Every present is in the post' : !t.bought ? 'No presents bought yet' : `${t.bought} of ${n} presents bought, ${t.posted || 'none'} posted`}</h2>${boss
      ? `<p>The page can’t message anyone, so tell the group ${v.lately ? 'to look again' : 'that the names are drawn'}. Nobody can see who has whom, and that includes you.</p><button class="outline" data-do="tell">${finger ? 'Tell the group' : 'Copy a message for the group'}</button>`
      : `<p>Nobody can see who has whom, and that includes ${esc(organiser)}.</p>`}`);
  }
  if (!boss) return put($('run'), `<h2>Waiting for the draw</h2><p>${esc(organiser)} draws the names when everyone’s in. Come back to this page afterwards, because it can’t message you.</p>${invite}`);
  const missing = MIN_PEOPLE - v.people.length, wrong = trouble(v);
  put($('run'), `<h2>Get everyone in</h2>${invite}${wrong.text ? `<p class="warn">${esc(wrong.text)}</p>` : ''}
    <button data-do="draw" ${missing > 0 || wrong.stuck ? 'disabled' : ''}>${missing > 0 ? `${missing} more ${missing === 1 ? 'person' : 'people'} to draw` : 'Draw the names'}</button>`);
}

function drawApart(v: View, boss: boolean) {
  const on = boss && v.stage === 'gather' && v.people.length >= MIN_PEOPLE;
  $('apart').hidden = !on;
  if (!on) return;
  const name = (id: string) => esc(v.people.find((p) => p.id === id)!.name);
  put($('pairs'), v.apart!.map(([a, b]) => `<li><span>${name(a)} and ${name(b)}</span><button class="link" data-do="together" data-a="${a}" data-b="${b}" aria-label="Take ${name(a)} and ${name(b)} off the list">Take off</button></li>`).join(''));
  const options = `<option value="">Pick a name</option>${v.people.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}`;
  for (const s of $('pair').querySelectorAll('select')) { const was = s.value; if (drawn.get(s) !== options) { put(s, options); s.value = was; if (s.selectedIndex < 0) s.value = ''; } }
}

// ------------------------------------------------------------------ questions that need a second thought
const dialog = $<HTMLDialogElement>('ask');
function question(title: string, body: string, yes: string, then: (form: FormData) => Promise<string>, no = 'Not now') {
  $('ask-body').innerHTML = `<h2 id="ask-title" tabindex="-1" autofocus>${title}</h2><form method="dialog" novalidate>${body}<p class="warn" role="alert"></p><div class="row"><button>${yes}</button><button type="button" class="link" data-close>${no}</button></div></form>`;
  const form = $('ask-body').querySelector('form')!, button = form.querySelector('button')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    button.disabled = true;
    const wrong = await then(new FormData(form));
    button.disabled = false;
    if (wrong) form.querySelector('.warn')!.textContent = wrong; else dialog.close();
  });
  dialog.showModal();
}
dialog.addEventListener('click', (e) => { if (e.target === dialog || (e.target as HTMLElement).closest('[data-close]')) dialog.close(); });

const pick = (list: { id: string; name: string }[], label: string) => `<label>${label} <select name="id"><option value="">Pick a name</option>${list.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>`;
const currencies = (now: string) => CURRENCIES.map((c) => `<option value="${c}" ${c === now ? 'selected' : ''}>${c} ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: c }).formatToParts(0).find((p) => p.type === 'currency')!.value.replace(c, '')}</option>`).join('');
const readPlan = (f: FormData) => ({ title: String(f.get('title')), amount: Number(String(f.get('amount')).replace(/[,\s]/g, '')), currency: String(f.get('currency')), day: String(f.get('day')) });

const DO: Record<string, (b: HTMLElement) => Promise<string | void> | string | void> = {
  show: () => { shown = true; drawFriend(view!); },
  hide: () => { shown = false; drawFriend(view!); $('friend').querySelector('button')?.focus(); },
  read: () => { try { localStorage.setItem('friend-read', `${view!.room}${view!.lately!.at}`); } catch { /* private window */ } show(view!); },
  'progress-none': () => act({ do: 'progress', progress: 'none' }),
  'progress-bought': () => act({ do: 'progress', progress: 'bought' }),
  'progress-posted': () => act({ do: 'progress', progress: 'posted' }),
  here: () => act({ do: 'arrived', on: true }),
  'not-here': () => act({ do: 'arrived', on: false }),
  address: async () => { const f = view!.friend!; try { await navigator.clipboard.writeText(`${f.name}\n${f.address}`); toast('Address copied.'); } catch { toast('This browser won’t copy. Press and hold the address instead.'); } },
  invite: () => send(`Join “${view!.title}”, our Secret Santa. Write your wishlist here:`, groupLink(), 'Invite copied. Paste it in your group chat.'),
  tell: () => send(view!.lately ? `${view!.lately.name} can’t take part in “${view!.title}” any more. Open your page and look in your stocking again, because your person may have changed:` : `The names are drawn for “${view!.title}”. Open your page to see who you have:`, groupLink(), 'Message copied. Paste it in your group chat.'),
  own: () => send('', ownLink(), 'Copied. Keep it somewhere only you can see.'),
  together: (b) => act({ do: 'apart', a: b.dataset.a!, b: b.dataset.b!, on: false }),
  admit: (b) => act({ do: 'admit', id: b.dataset.id! }),
  refuse: (b) => act({ do: 'remove', id: b.dataset.id! }),
  draw: () => {
    const v = view!, without = v.people.filter((p) => !p.hasWish).map((p) => p.name);
    question('Draw the names?', `<p>${v.people.length} people: ${esc(names(v.people.map((p) => p.name)))}.</p><p>Check that you know everyone, because each of them will see one other person’s wishlist and address.</p>${without.length ? `<p class="small">No wishlist yet from ${esc(names(without))}. They can still write one afterwards.</p>` : ''}`, 'Draw the names', () => act({ do: 'draw' }));
  },
  plan: () => {
    const v = view!;
    question('The budget and the day', `<label>Name of the group <input name="title" maxlength="40" value="${esc(v.title)}" /></label><div class="pair"><label>Budget <input name="amount" inputmode="numeric" maxlength="7" value="${v.amount}" /></label><label>Currency <select name="currency">${currencies(v.currency)}</select></label></div>
      <label>Gift day <input name="day" type="date" value="${v.day}" ${v.stage === 'drawn' ? `min="${v.day}"` : ''} /></label>${v.stage === 'drawn' ? '<p class="small">The names come out that day, so it can only move later now.</p>' : ''}`, 'Save', (f) => act({ do: 'plan', ...readPlan(f) }));
  },
  drop: () => {
    const v = view!;
    question(v.stage === 'gather' ? 'Take someone out' : 'Who has dropped out?', `${pick([...v.people].filter((p) => p.id !== v.you), 'Person')}<p>Their wishlist and address are deleted.${v.stage === 'gather' ? '' : ' Whoever was buying for them gets someone else, and everyone who has already bought a present keeps their person if possible. You won’t be told what changed.'}</p>`,
      'Take them out', async (f) => (f.get('id') ? act({ do: 'remove', id: String(f.get('id')) }) : 'Pick a name first.'));
  },
  leave: () => {
    const v = view!, posted = v.progress === 'posted';
    question('Leave the group?', `<p>${posted ? 'You’ve already posted your present, so there’s nothing left for you to do. You can stay in and still get yours.' : `Your wishlist and address are deleted.${v.stage === 'drawn' ? ' Nobody is told who you had. Someone else will buy for them.' : ''}`}</p>`, posted ? 'Leave anyway' : 'Leave the group', () => act({ do: 'leave' }), 'Stay in');
  },
};
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do], [data-go], [data-room]');
  if (!b) return;
  if (b.dataset.go) { if (b.dataset.go === 'join') aim(''); go(b.dataset.go as Screen); return; }
  if (b.dataset.room) { const s = seats().find((x) => x.room === b.dataset.room); if (s) void open(s); return; }
  void Promise.resolve(DO[b.dataset.do!](b)).then((wrong) => { if (wrong) toast(wrong); });
});
$('all').addEventListener('click', () => { seat = null; view = null; clearTimeout(timer); $('lost').hidden = true; document.title = 'Christmas Friend'; go('home'); });

// ------------------------------------------------------------------ forms
const wish = (name: 'wish' | 'address') => $<HTMLFormElement>('wish').elements.namedItem(name) as HTMLTextAreaElement;
$('wish').addEventListener('input', () => { wishTouched = true; $('saved').textContent = ''; });
$('wish').addEventListener('submit', async (e) => {
  e.preventDefault();
  const a = wish('wish').value, b = wish('address').value, wrong = await act({ do: 'wish', wish: a, address: b });
  if (!wrong && wish('wish').value === a && wish('address').value === b) wishTouched = false;
  $('saved').textContent = wrong || 'Saved. You can change it any time.';
});
addEventListener('beforeunload', (e) => { if (wishTouched && seat) e.preventDefault(); });

$('pair').addEventListener('submit', async (e) => {
  e.preventDefault();
  const [a, b] = [...$('pair').querySelectorAll('select')], wrong = a.value && b.value ? await act({ do: 'apart', a: a.value, b: b.value, on: true }) : 'Pick two names first.';
  if (wrong) toast(wrong); else a.value = b.value = '';
});

const start = $<HTMLFormElement>('start'), join = $<HTMLFormElement>('join');
const box = (f: HTMLFormElement, name: string) => f.elements.namedItem(name) as HTMLInputElement;
async function enter(form: HTMLFormElement, what: Ask, name: string) {
  const button = form.querySelector('button')!, warn = form.querySelector('.warn')!;
  button.disabled = true;
  warn.textContent = '';
  try {
    const a = await ask(what);
    if (a.ok && a.token && a.view) { try { localStorage.setItem('player-name', name); } catch { /* private window */ } sitDown(a.token, a.view); } else if (!a.ok) warn.textContent = a.reason;
  } catch { warn.textContent = 'The server didn’t answer. Check your connection and try again.'; }
  button.disabled = false;
}
start.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(start), name = String(f.get('name')).trim();
  void enter(start, { do: 'start', name, ...readPlan(f) }, name);
});

let aimed = ''; // the room an invite link leads to
function aim(room: string) {
  aimed = room;
  $('code-row').hidden = Boolean(room);
  $('join-title').textContent = 'Join a group';
  $('join-lead').textContent = room ? 'Type the name everyone knows you by.' : 'Type the code the organiser sent you.';
  if (room) ask({ do: 'peek', room }).then((a) => {
    if (aimed !== room) return;
    if (a.ok && a.peek) {
      $('join-title').textContent = `Join ${a.peek.title}`;
      if (a.peek.drawn) $('join-lead').textContent = 'The names are already drawn, so the organiser will have to let you in. If you’ve joined before, open your own link instead.';
    } else if (!a.ok) { aim(''); join.querySelector('.warn')!.textContent = a.reason; }
  }).catch(() => { $('lost').hidden = false; });
}
join.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = box(join, 'name').value.trim(), typed = box(join, 'code').value, warn = join.querySelector('.warn')!;
  if (!aimed && isElsewhere('friend', typed, name)) return;
  const room = aimed || roomPart(codeFor('friend', typed) ?? '');
  if (!room) { warn.textContent = 'The code has six letters and starts with CF. Check the message you were sent.'; return; }
  const mine = seats().find((s) => s.room === room);
  if (mine) { void open(mine); return; }
  void enter(join, { do: 'join', room, name }, name);
});

// ------------------------------------------------------------------ the first screen
const soon = (days: number) => new Date(Date.now() + 5.5 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
const christmas = `${soon(0).slice(0, 4)}-12-25`;
box(start, 'day').value = christmas >= soon(2) ? christmas : soon(7);
box(start, 'day').min = soon(1);
box(start, 'amount').value = '1000';
box(start, 'currency').innerHTML = currencies('INR');
try { box(start, 'name').value = box(join, 'name').value = localStorage.getItem('player-name') ?? ''; } catch { /* private window */ }
startSnow($<HTMLCanvasElement>('snow'), calm);

function arrive() {
  const sentBy = sentHere('friend'), own = /^#([A-Z]{6})\.([0-9a-f]{32})$/.exec(location.hash), link = codeFor('friend', new URLSearchParams(location.search).get('join') ?? '');
  history.replaceState(null, '', location.pathname); // a token must not stay in the address bar
  const room = own ? roomPart(own[1]) : sentBy ? roomPart(sentBy.code) : link ? roomPart(link) : '';
  const mine = seats().find((s) => s.room === room);
  if (own) void open({ room, token: own[2], title: mine?.title ?? '' });
  else if (mine) void open(mine);
  else if (room) {
    aim(room);
    go('join');
    if (sentBy) { box(join, 'name').value = sentBy.name; void enter(join, { do: 'join', room, name: sentBy.name }, sentBy.name); }
  } else go('home');
}
addEventListener('hashchange', arrive);
arrive();
