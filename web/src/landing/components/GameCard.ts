import type { GameInfo } from '../config/games';

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Sizes and tilts differ a little from box to box, so the shelf looks like real presents rather than a grid. */
const WIDTHS = [380, 250, 280, 236, 268, 252];
const TILTS = [-0.8, 1.1, -0.6, 1.4, -1.1, 0.7];

/** One present on the shelf: a box sprite with a paper gift tag hanging in front of it. */
export function GameCard(game: GameInfo, index: number): HTMLElement {
  const live = game.status === 'live';
  const card = document.createElement('article');
  card.className = `gift gift--${live ? 'live' : 'soon'} gift--${game.accent}`;
  card.dataset.theme = game.theme;
  card.style.setProperty('--w', `${WIDTHS[index % WIDTHS.length]}px`);
  card.style.setProperty('--tilt', `${TILTS[index % TILTS.length]}deg`);
  card.setAttribute('aria-labelledby', `game-${game.id}`);

  const sprite = live && game.spriteOpen ? game.spriteOpen : game.spriteClosed;
  const box = `<div class="gift__box"><img src="${sprite}" width="400" height="${live ? 460 : 400}" alt="" loading="lazy" decoding="async">${live ? '<div class="zzz" aria-hidden="true"><span>z</span><span>z</span><span>z</span></div>' : ''}</div>`;

  const tag = live
    ? `<div class="gift__tag">
        <p class="gift__status">Ready to play</p>
        <h3 id="game-${game.id}">${escape(game.title)}</h3>
        <p>${escape(game.blurb)}</p>
        <ul class="chips">${(game.chips ?? []).map((c) => `<li>${escape(c)}</li>`).join('')}<li>Best on a laptop</li></ul>
        <div class="gift__actions">
          <a class="btn btn--gold" href="${escape(game.url ?? '#')}" aria-describedby="game-${game.id}">Play now</a>
          <a href="#how">How it works</a>
        </div>
      </div>`
    : `<div class="gift__tag">
        <p class="gift__status">Santa is wrapping this one.</p>
        <h3 id="game-${game.id}">${escape(game.title)}</h3>
        <p>${escape(game.blurb)}</p>
        <div class="wrapbar" role="progressbar" aria-label="In development"></div>
        <p class="wrapnote">In development</p>
      </div>`;

  card.innerHTML = box + tag;
  return card;
}
