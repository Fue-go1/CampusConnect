/**
 * discover.js — Screen 02: Discover feed (home)
 * Same layout on phone (Figma 02) and PC (Figma D02): a greeting and search
 * box, one row of filter chips, the "For you" cards and the "More this week"
 * rows.
 *  - "For you": a short list (Hick's law) of events in the next 7 days that
 *    match the student's interests or followed clubs and do not clash with
 *    their timetable, each with a reason label, plus one "Try something new"
 *    pick. Logic lives in recommend.js. The posters play their Figma
 *    animations, with a Pause / Play button on each (posterMotion.js).
 *  - "More this week" and "Later": every other upcoming event as a compact
 *    row with a date badge.
 *  - Chips (Today, This week, a category) and the search box switch the
 *    cards to a filtered list.
 * Phones show one column; the PC shows a three-column grid (CSS).
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvents } from '../data.js';
import { recommend } from '../recommend.js';
import { esc, eventStart, startOfDay, addDays, now, plural, greeting, dateBadge } from '../utils.js';
import { emptyState, featureCard, dateRow } from '../components/eventCard.js';
import { initPosterMotion } from '../components/posterMotion.js';
import { icons, figIcon } from '../components/icons.js';

// Filters are remembered for the session so they survive opening an event and coming back.
const filters = { query: '' };

export default {
  title: 'Discover',
  roles: ['student'],
  render: (main) => renderFeed(main),
};

/* ------------------------------------------------------------ feed */

/** Filter chips (Figma 02 and D02). One is selected at a time. */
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

function renderFeed(main) {
  const upcoming = getEvents().filter((ev) => !ev.isPast);
  main.innerHTML = `
    <header class="dhead">
      <div class="dhead__text">
        <p class="dhead__kicker">${esc(greeting())}</p>
        <h1 class="screen-title" tabindex="-1">Discover</h1>
      </div>
      <div class="search dsearch">
        <label for="search-input" class="sr-only">Search events and clubs</label>
        ${figIcon('search')}
        <input id="search-input" type="search" placeholder="Search events or clubs" value="${esc(filters.query)}" autocomplete="off" enterkeyhint="search">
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
    stopMotion = initPosterMotion(out); // posters on the cards play their Figma animations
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
