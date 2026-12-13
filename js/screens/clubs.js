/**
 * clubs.js — Screen 04: Club directory
 * All clubs with search and category chips. Same header on phone and PC.
 *  - Phone (Figma 04): one compact row per club with an initials avatar,
 *    "Category · meeting time", and "Following" or a chevron on the right.
 *  - PC (Figma D04): a three-column grid of tiles with a Follow button on
 *    each tile.
 */
import * as store from '../store.js';
import { getClubs, getEvents } from '../data.js';
import { CATEGORIES, esc, plural, isDesktop, initials } from '../utils.js';
import { toggleFollow } from '../actions.js';
import { emptyState } from '../components/eventCard.js';
import { icons, figIcon } from '../components/icons.js';

const filters = { query: '', category: '' };

/** Meeting day and time without the room ("Tuesdays, 4 PM · Design Studio" -> "Tuesdays, 4 PM"). */
export function meetsWhen(club) {
  return String(club.meets || '').split(' · ')[0];
}

/** Phone row (Figma 04 "Club row"). */
function clubRow(club, index) {
  const following = store.isFollowing(club.id);
  return `
  <article class="card crow">
    ${clubAvatar(club, index)}
    <div class="crow__text">
      <h2 class="crow__title"><a class="stretched-link" href="#/club/${esc(club.id)}">${esc(club.name)}</a></h2>
      <p class="crow__meta">${esc(club.category)} · ${esc(meetsWhen(club))}</p>
    </div>
    ${following ? '<span class="crow__following">Following</span>' : `<span class="crow__chev">${figIcon('chevron')}</span>`}
  </article>`;
}

export default {
  title: 'Clubs',
  roles: ['student'],
  render: (main) => renderClubs(main),
};

/* ------------------------------------------------------------ PC tiles */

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

function renderClubs(main) {
  const desktop = isDesktop();
  const clubs = getClubs();
  const events = getEvents().filter((e) => !e.isPast);
  const upcoming = (id) => events.filter((e) => e.clubId === id).length;
  const usedCategories = CATEGORIES.filter((c) => clubs.some((club) => club.category === c));

  main.innerHTML = `
    <header class="dhead">
      <div class="dhead__text"><h1 class="screen-title" tabindex="-1">Clubs</h1></div>
      <div class="search dsearch">
        <label for="club-search" class="sr-only">Search clubs</label>
        ${figIcon('search')}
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
      ? (desktop
        ? `<ul class="cgrid" role="list">${results.map((c) => `<li>${clubTile(c, clubs.indexOf(c), upcoming(c.id))}</li>`).join('')}</ul>`
        : `<ul class="crows" role="list">${results.map((c) => `<li>${clubRow(c, clubs.indexOf(c))}</li>`).join('')}</ul>`)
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
