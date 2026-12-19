import { GameCard } from '../components/GameCard';
import { GAMES, type GameTheme } from '../config/games';

type Filter = 'all' | GameTheme;
const PER_ROW = 3;

/** Builds the shelf from config/games.ts and wires the Christmas / New Year filter tabs. */
export function initShelf() {
  const rows = document.getElementById('gifts')!;
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.tabs [role="tab"]')];
  const wide = matchMedia('(min-width: 768px)');

  function render(filter: Filter) {
    rows.replaceChildren();
    const shown = GAMES.map((game, index) => ({ game, index })).filter(({ game }) => filter === 'all' || game.theme === filter);
    const size = wide.matches ? PER_ROW : shown.length || 1;
    for (let i = 0; i < shown.length; i += size) {
      const row = document.createElement('div');
      row.className = 'shelf__row';
      shown.slice(i, i + size).forEach(({ game, index }) => row.append(GameCard(game, index)));
      rows.append(row);
    }
  }

  function select(tab: HTMLButtonElement) {
    tabs.forEach((t) => { t.setAttribute('aria-selected', String(t === tab)); t.tabIndex = t === tab ? 0 : -1; });
    rows.setAttribute('aria-labelledby', tab.id);
    render(tab.dataset.filter as Filter);
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (e) => {
      const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      const target = tabs[(next + tabs.length) % tabs.length];
      target.focus();
      select(target);
    });
  });
  wide.addEventListener('change', () => render((tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.filter as Filter) ?? 'all'));
  render('all');
}
