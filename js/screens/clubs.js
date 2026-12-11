/**
 * clubs.js — Screen 04: Club directory
 * All clubs with search and one category filter. Each card shows the
 * category (text, not just colour), size, meeting time and whether the
 * student follows the club.
 *
 * On a PC (Figma D04) the clubs are shown as a three-column grid of tiles
 * with category chips above and a Follow button on each tile.
 */
import * as store from '../store.js';
import { getClubs, getEvents } from '../data.js';
import { CATEGORIES, esc, categoryColor, plural, isDesktop, initials } from '../utils.js';
import { toggleFollow } from '../actions.js';
import { screenHeader } from '../components/layout.js';
import { emptyState } from '../components/eventCard.js';
import { icons } from '../components/icons.js';

const filters = { query: '', category: '' };

export function clubCard(club, upcomingCount) {
  const following = store.isFollowing(club.id);
  return `
  <article class="card club-card">
    <div class="club-card__avatar" style="--cat:${categoryColor(club.category)}" aria-hidden="true">${esc(club.name.replace(/^(The|ACity)\s+/i, '').charAt(0))}</div>
    <div class="club-card__body">
      <h2 class="club-card__title"><a class="stretched-link" href="#/club/${esc(club.id)}">${esc(club.name)}</a></h2>
      <p class="club-card__meta"><span class="tag">${esc(club.category)}</span>
        ${club.members ? `<span>${club.members} members</span>` : '<span>University department</span>'}</p>
      <p class="meta">${icons.clock}<span>${esc(club.meets)}</span></p>
      <div class="badges">
        ${following ? `<span class="badge badge--going">${icons.check}Following</span>` : ''}
        ${upcomingCount ? `<span class="badge">${plural(upcomingCount, 'upcoming event')}</span>` : ''}
      </div>
    </div>
  </article>`;
}

export default {
  title: 'Clubs',
  roles: ['student'],

  render(main) {
    if (isDesktop()) return renderDesktop(main);
    const clubs = getClubs();
    const events = getEvents().filter((e) => !e.isPast);
    const upcoming = (id) => events.filter((e) => e.clubId === id).length;
    const usedCategories = CATEGORIES.filter((c) => clubs.some((club) => club.category === c));

    main.innerHTML = `
      ${screenHeader({ title: 'Clubs', eyebrow: `${clubs.length} clubs and groups` })}
      <div class="search">
        <label for="club-search" class="sr-only">Search clubs</label>
        ${icons.search}
        <input id="club-search" type="search" placeholder="Search clubs" value="${esc(filters.query)}" autocomplete="off">
      </div>
      <div class="filter-row">
        <label class="select-wrap"><span class="sr-only">Category</span>
          <select id="club-category">
            <option value="">All categories</option>
            ${usedCategories.map((c) => `<option value="${esc(c)}" ${filters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select></label>
      </div>
      <p class="result-count" id="club-count" role="status"></p>
      <div id="club-list"></div>`;

    const list = main.querySelector('#club-list');
    const count = main.querySelector('#club-count');

    const draw = () => {
      const q = filters.query.trim().toLowerCase();
      const results = clubs.filter((c) =>
        (!filters.category || c.category === filters.category) &&
        (!q || `${c.name} ${c.description} ${c.category}`.toLowerCase().includes(q)));
      count.textContent = plural(results.length, 'club');
      list.innerHTML = results.length
        ? `<ul class="card-list" role="list">${results.map((c) => `<li>${clubCard(c, upcoming(c.id))}</li>`).join('')}</ul>`
        : emptyState({ title: 'No clubs found', text: 'Try another word or choose “All categories”.', icon: icons.search });
    };
    draw();

    main.querySelector('#club-search').addEventListener('input', (e) => { filters.query = e.target.value; draw(); });
    main.querySelector('#club-category').addEventListener('change', (e) => { filters.category = e.target.value; draw(); });
  },
};

/* ------------------------------------------------------------ PC layout */

/** Avatar colour styles from Figma D04, used in turn so neighbours differ. */
const AVATAR_STYLES = ['accent', 'ink', 'soft'];

/** Club tile for the PC grid. Also used on the club profile header. */
export function clubAvatar(club, index = 0, extraClass = '') {
  return `<span class="avatar avatar--${AVATAR_STYLES[index % AVATAR_STYLES.length]} ${extraClass}" aria-hidden="true">${esc(initials(club.name))}</span>`;
}

function clubTile(club, index, upcomingCount) {
  const following = store.isFollowing(club.id);
  return `
  <article class="card ctile">
    <div class="ctile__head">
      ${clubAvatar(club, index)}
      <div class="ctile__name">
        <h2 class="ctile__title"><a class="stretched-link" href="#/club/${esc(club.id)}">${esc(club.name)}</a></h2>
        <p class="ctile__meta">${esc(club.category)} · ${esc(club.meets)}</p>
      </div>
    </div>
    <p class="ctile__desc">${esc(club.description)}</p>
    <div class="ctile__foot">
      <button type="button" class="chip card-extra" data-follow="${esc(club.id)}" aria-pressed="${following}">${following ? `${icons.check}Following` : 'Follow'}<span class="sr-only"> ${esc(club.name)}</span></button>
      ${upcomingCount ? `<span class="ctile__count">${plural(upcomingCount, 'upcoming event')}</span>` : ''}
    </div>
  </article>`;
}

function renderDesktop(main) {
  const clubs = getClubs();
  const events = getEvents().filter((e) => !e.isPast);
  const upcoming = (id) => events.filter((e) => e.clubId === id).length;
  const usedCategories = CATEGORIES.filter((c) => clubs.some((club) => club.category === c));

  main.innerHTML = `
    <header class="dhead">
      <div class="dhead__text"><h1 class="screen-title" tabindex="-1">Clubs</h1></div>
      <div class="search dsearch">
        <label for="club-search" class="sr-only">Search clubs</label>
        ${icons.search}
        <input id="club-search" type="search" placeholder="Search clubs" value="${esc(filters.query)}" autocomplete="off">
      </div>
    </header>
    <div class="chips dchips" role="group" aria-label="Filter clubs by category">
      ${['', ...usedCategories].map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="${filters.category === c}">${esc(c || 'All')}</button>`).join('')}
    </div>
    <h2 class="mlabel" id="club-count" role="status"></h2>
    <div id="club-list"></div>`;

  const list = main.querySelector('#club-list');
  const count = main.querySelector('#club-count');
  const draw = () => {
    const q = filters.query.trim().toLowerCase();
    const results = clubs.filter((c) =>
      (!filters.category || c.category === filters.category) &&
      (!q || `${c.name} ${c.description} ${c.category}`.toLowerCase().includes(q)));
    count.textContent = plural(results.length, 'club');
    main.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === filters.category)));
    list.innerHTML = results.length
      ? `<ul class="cgrid" role="list">${results.map((c) => `<li>${clubTile(c, clubs.indexOf(c), upcoming(c.id))}</li>`).join('')}</ul>`
      : emptyState({ title: 'No clubs found', text: 'Try another word or choose “All”.', icon: icons.search });
  };
  draw();

  // Follow redraws only the grid, then puts focus back on the same button.
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-follow]');
    if (!btn) return;
    const club = clubs.find((c) => c.id === btn.dataset.follow);
    toggleFollow(club, () => { draw(); list.querySelector(`[data-follow="${CSS.escape(club.id)}"]`)?.focus(); });
  });
  main.querySelector('#club-search').addEventListener('input', (e) => { filters.query = e.target.value; draw(); });
  main.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { filters.category = b.dataset.cat; draw(); }));
}
