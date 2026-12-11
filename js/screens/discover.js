/**
 * discover.js — Screen 02: Discover feed (home)
 * 1. "Featured on campus": a row of the three poster events, swiped
 *    sideways. The posters play their Figma animations, with a Pause /
 *    Play button on each (components/posterMotion.js).
 * 2. "This week for you": a short list (Hick's law) of events in the next
 *    7 days that match the student's interests or followed clubs and do not
 *    clash with their timetable, each with a reason label, plus one
 *    "Try something new" pick. Logic lives in recommend.js.
 * 3. "All events": everything upcoming, with search and three small filters
 *    (date, category, club).
 *
 * On a PC (Figma D02) the screen becomes a greeting and search box, one row
 * of filter chips, a three-column grid of large cards and a two-column list
 * of "More this week" rows. Both layouts share the same filters and logic.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvents, getClubs } from '../data.js';
import { recommend } from '../recommend.js';
import { CATEGORIES, esc, eventStart, startOfDay, addDays, now, plural, isDesktop, greeting, dateBadge } from '../utils.js';
import { eventCard, emptyState, featureCard, dateRow, posterCard } from '../components/eventCard.js';
import { initPosterMotion } from '../components/posterMotion.js';
import { icons } from '../components/icons.js';

// Filters are remembered for the session so they survive opening an event and coming back.
const filters = { query: '', when: 'all', category: '', club: '' };

const WHEN_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'later', label: 'Later' },
];

/** Applies search and filters to the upcoming events. Featured events stay on top. */
function filterEvents(events) {
  const today = startOfDay(now());
  const tomorrow = addDays(today, 1);
  const weekEnd = addDays(today, 7);
  const q = filters.query.trim().toLowerCase();

  return events
    .filter((ev) => {
      const start = eventStart(ev);
      if (filters.when === 'today' && !(start >= today && start < tomorrow)) return false;
      if (filters.when === 'week' && !(start < weekEnd)) return false;
      if (filters.when === 'later' && !(start >= weekEnd)) return false;
      if (filters.category && !(ev.tags || []).includes(filters.category)) return false;
      if (filters.club && ev.clubId !== filters.club) return false;
      if (q && !`${ev.title} ${ev.club?.name || ''}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => (Number(Boolean(b.featured)) - Number(Boolean(a.featured))) || (eventStart(a) - eventStart(b)));
}

function forYouSection(upcoming) {
  const profile = store.getProfile();
  const follows = store.get(KEYS.follows, []);
  const personalised = profile.interests.length > 0 || follows.length > 0;
  const { items, hiddenByClash } = recommend(upcoming, { interests: profile.interests, busy: profile.busy, follows });

  const subtitle = personalised
    ? `Based on ${profile.interests.length ? `your interests (${profile.interests.join(', ')})` : 'clubs you follow'}${profile.busy.length ? ' and your free time' : ''}.`
    : 'You skipped set-up, so here is what is popular.';
  const clashNote = hiddenByClash
    ? `<p class="hint">${icons.info}<span>${plural(hiddenByClash, 'event')} this week ${hiddenByClash === 1 ? 'is' : 'are'} hidden because ${hiddenByClash === 1 ? 'it clashes' : 'they clash'} with your classes.</span></p>`
    : '';

  const body = items.length
    ? `<ul class="card-list" role="list">${items.map((it) => `<li>${eventCard(it.event, { reason: it.reason, reasonKind: it.kind })}</li>`).join('')}</ul>`
    : emptyState({
      title: 'Nothing for you this week',
      text: 'No events match your interests and free time in the next 7 days. Try adding more interests, or browse all events below.',
      actionLabel: 'Edit interests',
      actionHref: '#/setup',
    });

  return `
    <section class="section" aria-labelledby="foryou-title">
      <div class="section-head">
        <h2 class="section-title" id="foryou-title">${personalised ? 'This week for you' : 'Popular this week'}</h2>
        <a class="link-small" href="#/setup">${personalised ? 'Edit interests' : 'Set interests'}</a>
      </div>
      <p class="hint">${esc(subtitle)}</p>
      ${clashNote}
      ${body}
    </section>`;
}

export default {
  title: 'Discover',
  roles: ['student'],

  render(main) {
    if (isDesktop()) return renderDesktop(main);
    const events = getEvents().filter((ev) => !ev.isPast);
    const featured = events.filter((ev) => ev.featured).sort((a, b) => eventStart(a) - eventStart(b));
    const clubs = getClubs();
    const usedCategories = CATEGORIES.filter((c) => events.some((ev) => (ev.tags || []).includes(c)));

    main.innerHTML = `
      <header class="screen-header screen-header--home">
        <div class="screen-header__text">
          <p class="eyebrow">Academic City · CampusConnect</p>
          <h1 class="screen-title" tabindex="-1">Discover</h1>
        </div>
      </header>

      <div class="search">
        <label for="search-input" class="sr-only">Search events and clubs</label>
        ${icons.search}
        <input id="search-input" type="search" placeholder="Search events or clubs" value="${esc(filters.query)}" autocomplete="off" enterkeyhint="search">
      </div>

      <div id="personal-sections" ${filters.query ? 'hidden' : ''}>
        ${featured.length ? `
        <section class="section" aria-labelledby="featured-title">
          <h2 class="section-title" id="featured-title">Featured on campus</h2>
          <ul class="poster-strip" role="list">${featured.map((ev) => `<li>${posterCard(ev)}</li>`).join('')}</ul>
        </section>` : ''}
        ${forYouSection(events)}
      </div>

      <section class="section" aria-labelledby="all-title">
        <h2 class="section-title" id="all-title">All events</h2>
        <div class="filters">
          <fieldset class="segmented">
            <legend class="sr-only">When</legend>
            ${WHEN_OPTIONS.map((o) => `
              <label class="segmented__item"><input type="radio" name="when" value="${o.value}" ${filters.when === o.value ? 'checked' : ''}><span>${o.label}</span></label>`).join('')}
          </fieldset>
          <div class="filter-row">
            <label class="select-wrap"><span class="sr-only">Category</span>
              <select id="filter-category">
                <option value="">All categories</option>
                ${usedCategories.map((c) => `<option value="${esc(c)}" ${filters.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select></label>
            <label class="select-wrap"><span class="sr-only">Club</span>
              <select id="filter-club">
                <option value="">All clubs</option>
                ${clubs.map((c) => `<option value="${esc(c.id)}" ${filters.club === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select></label>
          </div>
        </div>
        <p class="result-count" id="result-count" role="status"></p>
        <div id="all-list"></div>
      </section>`;

    const list = main.querySelector('#all-list');
    const count = main.querySelector('#result-count');
    const personal = main.querySelector('#personal-sections');

    // Only the "All events" list is redrawn when filters change, so keyboard
    // focus stays on the filter the user is using.
    const drawList = () => {
      const results = filterEvents(events);
      const active = filters.query || filters.when !== 'all' || filters.category || filters.club;
      count.textContent = filters.query
        ? `${plural(results.length, 'result')} for “${filters.query.trim()}”`
        : `${plural(results.length, 'event')}`;
      list.innerHTML = results.length
        ? `<ul class="card-list" role="list">${results.map((ev) => `<li>${eventCard(ev, { reason: ev.featured ? 'Featured' : '', reasonKind: 'featured' })}</li>`).join('')}</ul>`
        : `${emptyState({ title: 'No events found', text: 'Try another search word or fewer filters.', icon: icons.search })}
           ${active ? '<div class="center"><button type="button" class="btn btn--secondary" id="clear-filters">Clear search and filters</button></div>' : ''}`;
      list.querySelector('#clear-filters')?.addEventListener('click', () => {
        Object.assign(filters, { query: '', when: 'all', category: '', club: '' });
        main.querySelector('#search-input').value = '';
        main.querySelector('input[name="when"][value="all"]').checked = true;
        main.querySelector('#filter-category').value = '';
        main.querySelector('#filter-club').value = '';
        personal.hidden = false;
        drawList();
        main.querySelector('#search-input').focus();
      });
    };
    drawList();

    main.querySelector('#search-input').addEventListener('input', (e) => {
      filters.query = e.target.value;
      personal.hidden = Boolean(filters.query.trim()); // focus on results while searching
      drawList();
    });
    main.querySelectorAll('input[name="when"]').forEach((r) => r.addEventListener('change', () => { filters.when = r.value; drawList(); }));
    main.querySelector('#filter-category').addEventListener('change', (e) => { filters.category = e.target.value; drawList(); });
    main.querySelector('#filter-club').addEventListener('change', (e) => { filters.club = e.target.value; drawList(); });
    return initPosterMotion(main);
  },
};

/* ------------------------------------------------------------ PC layout */

/** Chips shown on PC (Figma D02). One is selected at a time. */
const DESK_CHIPS = [
  { value: 'foryou', label: 'For you' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  ...['Music', 'Arts', 'Tech', 'Career', 'Faith', 'Sports'].map((c) => ({ value: c, label: c })),
];
let deskChip = 'foryou';

const monoLabel = (text, id) => `<h2 class="mlabel" id="${id}">${esc(text)}</h2>`;
const cardGrid = (evs, opts = () => ({})) => `<ul class="dgrid" role="list">${evs.map((ev) => `<li>${featureCard(ev, opts(ev))}</li>`).join('')}</ul>`;
const rowGrid = (evs) => `<ul class="drows" role="list">${evs.map((ev) => `<li>${dateRow(ev, dateBadge(ev.date))}</li>`).join('')}</ul>`;
const byDate = (a, b) => eventStart(a) - eventStart(b);

function deskForYou(upcoming) {
  const profile = store.getProfile();
  const follows = store.get(KEYS.follows, []);
  const personalised = profile.interests.length > 0 || follows.length > 0;
  const { items, hiddenByClash } = recommend(upcoming, { interests: profile.interests, busy: profile.busy, follows });
  const shown = new Set(items.map((it) => it.event.id));
  const weekEnd = addDays(startOfDay(now()), 7);
  const rest = upcoming.filter((ev) => !shown.has(ev.id)).sort(byDate);
  const thisWeek = rest.filter((ev) => eventStart(ev) < weekEnd);
  const later = rest.filter((ev) => eventStart(ev) >= weekEnd);
  const reasons = new Map(items.map((it) => [it.event.id, { reason: it.reason, reasonKind: it.kind }]));

  const clashNote = hiddenByClash
    ? `<p class="hint">${icons.info}<span>${plural(hiddenByClash, 'event')} this week ${hiddenByClash === 1 ? 'is' : 'are'} hidden because ${hiddenByClash === 1 ? 'it clashes' : 'they clash'} with your classes. <a href="#/setup">Edit timetable</a></span></p>`
    : '';
  const head = personalised ? 'For you' : 'Popular this week';
  return `
    <section class="dsection" aria-labelledby="foryou-title">
      <div class="dsection__head">
        ${monoLabel(`${head} · ${plural(items.length, 'event')}`, 'foryou-title')}
        <a class="link-small" href="#/setup">${personalised ? 'Edit interests' : 'Set interests'}</a>
      </div>
      ${clashNote}
      ${items.length ? cardGrid(items.map((it) => it.event), (ev) => reasons.get(ev.id)) : emptyState({
        title: 'Nothing for you this week',
        text: 'No events match your interests and free time in the next 7 days. Try adding more interests, or look at the events below.',
        actionLabel: 'Edit interests', actionHref: '#/setup',
      })}
    </section>
    ${thisWeek.length ? `<section class="dsection" aria-labelledby="week-title">${monoLabel('More this week', 'week-title')}${rowGrid(thisWeek)}</section>` : ''}
    ${later.length ? `<section class="dsection" aria-labelledby="later-title">${monoLabel('Later', 'later-title')}${rowGrid(later)}</section>` : ''}`;
}

function deskFiltered(upcoming) {
  const today = startOfDay(now());
  const q = filters.query.trim().toLowerCase();
  let list = upcoming;
  let label;
  if (q) {
    list = list.filter((ev) => `${ev.title} ${ev.club?.name || ''} ${(ev.tags || []).join(' ')}`.toLowerCase().includes(q));
    label = `${plural(list.length, 'result')} for “${filters.query.trim()}”`;
  } else if (deskChip === 'today') {
    list = list.filter((ev) => eventStart(ev) < addDays(today, 1));
    label = `Today · ${plural(list.length, 'event')}`;
  } else if (deskChip === 'week') {
    list = list.filter((ev) => eventStart(ev) < addDays(today, 7));
    label = `This week · ${plural(list.length, 'event')}`;
  } else {
    list = list.filter((ev) => (ev.tags || []).includes(deskChip));
    label = `${deskChip} · ${plural(list.length, 'event')}`;
  }
  list = [...list].sort(byDate);
  return `
    <section class="dsection" aria-labelledby="results-title">
      ${monoLabel(label, 'results-title')}
      ${list.length ? cardGrid(list, (ev) => ({ reason: ev.featured ? 'Featured' : '', reasonKind: 'featured' })) : `
        ${emptyState({ title: 'No events found', text: q ? 'Try another search word.' : 'Nothing here yet. Try another filter.', icon: icons.search })}
        <div class="center"><button type="button" class="btn btn--secondary" id="clear-filters">Show events for you</button></div>`}
    </section>`;
}

function renderDesktop(main) {
  const upcoming = getEvents().filter((ev) => !ev.isPast);
  main.innerHTML = `
    <header class="dhead">
      <div class="dhead__text">
        <p class="dhead__kicker">${esc(greeting())}</p>
        <h1 class="screen-title" tabindex="-1">Discover</h1>
      </div>
      <div class="search dsearch">
        <label for="search-input" class="sr-only">Search events and clubs</label>
        ${icons.search}
        <input id="search-input" type="search" placeholder="Search events, clubs, topics" value="${esc(filters.query)}" autocomplete="off" enterkeyhint="search">
      </div>
    </header>
    <div class="chips dchips" role="group" aria-label="Filter events">
      ${DESK_CHIPS.map((c) => `<button type="button" class="chip" data-chip="${esc(c.value)}" aria-pressed="${deskChip === c.value && !filters.query.trim()}">${esc(c.label)}</button>`).join('')}
    </div>
    <p class="sr-only" id="desk-status" role="status"></p>
    <div id="desk-results"></div>`;

  const out = main.querySelector('#desk-results');
  const status = main.querySelector('#desk-status');
  const search = main.querySelector('#search-input');
  let stopMotion = () => {};
  const draw = () => {
    const searching = Boolean(filters.query.trim());
    main.querySelectorAll('[data-chip]').forEach((b) => b.setAttribute('aria-pressed', String(!searching && b.dataset.chip === deskChip)));
    const home = !searching && deskChip === 'foryou';
    stopMotion();
    out.innerHTML = home ? deskForYou(upcoming) : deskFiltered(upcoming);
    stopMotion = initPosterMotion(out); // posters in the grid play their Figma animations
    status.textContent = out.querySelector('.mlabel')?.textContent || '';
    out.querySelector('#clear-filters')?.addEventListener('click', () => {
      filters.query = ''; search.value = ''; deskChip = 'foryou'; draw(); search.focus();
    });
  };
  draw();

  search.addEventListener('input', () => { filters.query = search.value; draw(); });
  main.querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', () => {
    deskChip = b.dataset.chip;
    filters.query = ''; search.value = '';
    draw();
  }));
  return () => stopMotion();
}
