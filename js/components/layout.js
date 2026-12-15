/**
 * layout.js
 * Shared page chrome: the screen header (title + back action), the bottom
 * navigation bar (phones) and the sidebar (PC). The bottom bar sits in the
 * thumb zone (Fitts's law). Both change with the role: students see
 * Discover, Clubs, My events, Passport, Profile; club executives see
 * Dashboard, Create, Profile.
 */
import { esc } from '../utils.js';
import * as store from '../store.js';
import { icons } from './icons.js';

/**
 * Screen header. Every screen has a visible <h1>; it gets focus after
 * navigation so screen-reader and keyboard users start at the new content.
 * @param {{ title: string, back?: string, eyebrow?: string, actions?: string }} opts
 *   back: fallback route for the back button (used if there is no history).
 */
export function screenHeader({ title, back, eyebrow = '', actions = '' }) {
  return `
  <header class="screen-header">
    ${back ? `<button type="button" class="icon-btn back-btn" data-back="${esc(back)}" aria-label="Back">${icons.back}</button>` : ''}
    <div class="screen-header__text">
      ${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}
      <h1 class="screen-title" tabindex="-1">${esc(title)}</h1>
    </div>
    ${actions ? `<div class="screen-header__actions">${actions}</div>` : ''}
  </header>`;
}

const STUDENT_NAV = [
  { route: 'discover', label: 'Discover', icon: 'discover' },
  { route: 'clubs', label: 'Clubs', icon: 'clubs', also: ['club'] },
  { route: 'my-events', label: 'My events', icon: 'myEvents' },
  { route: 'passport', label: 'Passport', icon: 'passport' },
  { route: 'profile', label: 'Profile', icon: 'profile', also: ['setup'] },
];

const EXEC_NAV = [
  { route: 'dashboard', label: 'Dashboard', icon: 'dashboard', also: ['edit', 'checkin'] },
  { route: 'create', label: 'Create', icon: 'create' },
  { route: 'profile', label: 'Profile', icon: 'profile' },
];

/*
 * PC sidebar (Figma component "Sidebar nav (desktop)"): logo, the same
 * destinations as the bottom bar, and a mode card at the bottom that
 * switches between Student and Club executive. The icons are the SVG files
 * exported from Figma (icons/nav/); CSS paints them with currentColor via a
 * mask so the active item turns magenta like in the design.
 */
const SIDE_ICONS = {
  discover: 'icons/nav/discover.svg',
  clubs: 'icons/nav/clubs.svg',
  'my-events': 'icons/nav/my-events.svg',
  passport: 'icons/nav/passport.svg',
  profile: 'icons/nav/profile.svg',
  dashboard: 'icons/nav/dashboard.svg',
  create: 'icons/nav/create.svg',
};
const SIDE_LABELS = { create: 'Create event' };

/** The logo block used in the sidebar and on the first-launch set-up card. */
export function logo() {
  return `<span class="logo"><span class="logo__mark" aria-hidden="true">C</span><span class="logo__name">CampusConnect</span></span>`;
}

/** Renders the bottom navigation (#bottom-nav) and the PC sidebar (#side-nav). CSS shows one of them. */
export function renderNav(role, currentRoute, execClubName = '') {
  const items = role === 'exec' ? EXEC_NAV : STUDENT_NAV;
  const isActive = (item) => item.route === currentRoute || (item.also || []).includes(currentRoute);

  const nav = document.getElementById('bottom-nav');
  if (nav) {
    nav.className = `bottom-nav bottom-nav--${items.length}`;
    // Same Figma icon files as the sidebar (Figma component "Bottom nav").
    nav.innerHTML = `<ul>${items.map((item) => `<li><a href="#/${item.route}" ${isActive(item) ? 'aria-current="page"' : ''}>
        <span class="bottom-nav__icon" style="-webkit-mask-image:url('${SIDE_ICONS[item.route]}');mask-image:url('${SIDE_ICONS[item.route]}')" aria-hidden="true"></span><span>${item.label}</span></a></li>`).join('')}</ul>`;
  }

  const side = document.getElementById('side-nav');
  if (side) {
    side.innerHTML = `
      <div class="side-nav__top">
        <a class="side-nav__logo" href="#/${role === 'exec' ? 'dashboard' : 'discover'}" aria-label="CampusConnect home">${logo()}</a>
        <ul>${items.map((item) => `<li><a class="side-nav__item" href="#/${item.route}" ${isActive(item) ? 'aria-current="page"' : ''}>
          <span class="side-nav__icon" style="-webkit-mask-image:url('${SIDE_ICONS[item.route]}');mask-image:url('${SIDE_ICONS[item.route]}')" aria-hidden="true"></span>
          <span>${esc(SIDE_LABELS[item.route] || item.label)}</span></a></li>`).join('')}</ul>
      </div>
      ${store.canUseExec() ? `
      <button type="button" class="side-nav__mode" data-switch-role="${role === 'exec' ? 'student' : 'exec'}">
        <span class="side-nav__mode-label">${role === 'exec' ? `Executive · ${esc(execClubName)}` : 'Student mode'}</span>
        <span class="side-nav__mode-action">${role === 'exec' ? 'Switch to student' : 'Switch to club executive'}</span>
      </button>` : `
      <a class="side-nav__mode" href="#/profile">
        <span class="side-nav__mode-label">Student mode</span>
        <span class="side-nav__mode-action">Executive sign-in</span>
      </a>`}`;
  }
}
