/**
 * app.js
 * Entry point. Loads the data, runs the hash router, draws the bottom
 * navigation, keeps two browser tabs in sync and starts the PWA features.
 *
 * Routing: the part of the URL after # picks the screen, e.g.
 *   #/discover   #/event/e01   #/club/tech   #/my-events   #/passport
 *   #/profile    #/setup       #/create      #/edit/e04    #/dashboard
 *   #/checkin/e04  #/scan/e04/{student uid} (a student's check-in code)
 * Each screen is a module in js/screens/ exporting
 *   { title, roles?, keepOnSync?, render(main, ctx) }
 * render() may return a cleanup function that runs when leaving the screen.
 */
import { loadData, getEvent, getEvents, getClub, onRemoteUpdate } from './data.js';
import { isFirebaseConfigured } from './firebase-config.js';
import * as store from './store.js';
import { KEYS } from './store.js';
import { renderNav } from './components/layout.js';
import { toast } from './components/toast.js';
import { initScrollFade } from './components/scrollFade.js';
import { esc, DESKTOP_QUERY } from './utils.js';
import { registerServiceWorker, setupInstallPrompt, showIOSInstallHint, setupOfflineBanner } from './pwa.js';
import { shouldShowTour, startTour } from './components/tour.js';

import setup from './screens/setup.js';
import discover from './screens/discover.js';
import eventDetail from './screens/event.js';
import clubs from './screens/clubs.js';
import club from './screens/club.js';
import myEvents from './screens/myEvents.js';
import passport from './screens/passport.js';
import profile from './screens/profile.js';
import create from './screens/create.js';
import dashboard from './screens/dashboard.js';
import checkin from './screens/checkin.js';
import scan from './screens/scan.js';

const ROUTES = {
  setup, discover, event: eventDetail, clubs, club,
  'my-events': myEvents, passport, profile,
  create, edit: create, dashboard, checkin, scan,
};

const main = document.getElementById('main');
let cleanup = null;
let currentRoute = null;
const historyStack = []; // our own record of visited hashes, for the Back button

/** Splits "#/event/e01" into { name: "event", param: "e01" }. */
function parseHash() {
  const raw = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [name = '', ...rest] = raw.split('/');
  return { name, param: rest.join('/'), hash: location.hash || '#/' };
}

function defaultRoute() {
  if (store.getRole() === 'exec') return 'dashboard';
  const profile = store.getProfile();
  return profile.onboarded || profile.skipped ? 'discover' : 'setup';
}

export function navigate(hash, { replace = false } = {}) {
  if (replace) {
    history.replaceState(null, '', hash);
    render();
  } else {
    location.hash = hash;
  }
}

/** Screen shown when a student opens an organiser-only screen (or the other way round). */
function wrongRoleScreen(screen) {
  const needsExec = screen.roles.includes('exec');
  const liveAuth = isFirebaseConfigured() && !store.isDemoMode();
  main.innerHTML = `
    <header class="screen-header"><div class="screen-header__text">
      <h1 class="screen-title" tabindex="-1">${needsExec ? 'For club executives' : 'Student screen'}</h1></div></header>
    <div class="stack">
      <p class="notice notice--info">${needsExec
        ? (liveAuth
          ? 'This screen is for club executives. Sign in with your executive account on the Profile screen to post and manage events.'
          : 'This screen is for club executives. Switch your role on the Profile screen to post and manage events.')
        : 'This screen is part of the student view.'}</p>
      <a class="btn btn--primary btn--block" href="#/profile">Go to Profile</a>
    </div>`;
}

/**
 * Draws the screen for the current hash.
 * @param {{ sync?: boolean }} opts  sync = re-render caused by a change in
 *   another tab or by an action on this screen: keep the scroll position and
 *   the focused element instead of jumping to the top.
 */
function render({ sync = false } = {}) {
  let { name, param, hash } = parseHash();

  if (!name || !ROUTES[name]) {
    // Unknown or empty hash: go to the home screen for this role.
    history.replaceState(null, '', `#/${defaultRoute()}`);
    ({ name, param, hash } = parseHash());
  } else if (name === 'discover' && !sync && store.getRole() === 'student') {
    // First launch: show interest set-up before the feed (only once).
    const p = store.getProfile();
    if (!p.onboarded && !p.skipped) {
      history.replaceState(null, '', '#/setup');
      ({ name, param, hash } = parseHash());
    }
  }

  // Track history for the Back button.
  if (!sync) {
    if (historyStack.length > 1 && historyStack[historyStack.length - 2] === hash) historyStack.pop();
    else if (historyStack[historyStack.length - 1] !== hash) historyStack.push(hash);
  }

  const screen = ROUTES[name];
  const role = store.getRole();
  const scrollY = window.scrollY;
  const focusedId = sync && document.activeElement && document.activeElement.id;

  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  currentRoute = name;
  document.body.dataset.route = name;
  document.body.dataset.role = role;

  renderNav(role, name, getClub(store.getExecClubId())?.name || '');

  if (screen.roles && !screen.roles.includes(role)) {
    wrongRoleScreen(screen);
  } else {
    main.innerHTML = '';
    try {
      cleanup = screen.render(main, { param, route: name, refresh, navigate, sync }) || null;
    } catch (err) {
      console.error(err);
      main.innerHTML = `<div class="stack"><h1 class="screen-title" tabindex="-1">Something went wrong</h1>
        <p class="notice notice--error">This screen could not be shown. ${esc(err.message)}</p>
        <a class="btn btn--primary" href="#/">Go home</a></div>`;
    }
  }

  const title = typeof screen.title === 'function' ? screen.title(param) : screen.title;
  document.title = `${title} · CampusConnect`;

  if (sync) {
    jumpTo(scrollY);
    if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
  } else {
    jumpTo(0);
    // Move focus to the new screen's heading so screen readers announce it.
    main.querySelector('.screen-title')?.focus({ preventScroll: true });
    // Auto-start the tour the first time a student reaches Discover.
    if (currentRoute === 'discover' && shouldShowTour()) {
      setTimeout(startTour, 400);
    }
  }
}

/**
 * Scrolls without animation. The page uses smooth scrolling (for in-page
 * jumps), which would otherwise make a new screen glide up from the old
 * scroll position instead of opening at the top.
 */
function jumpTo(y) {
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  void getComputedStyle(root).scrollBehavior; // apply it now, or the browser still uses smooth
  window.scrollTo(0, y);
  root.style.scrollBehavior = '';
}

/** Re-renders the current screen in place (keeps scroll and focus). */
export function refresh() {
  render({ sync: true });
}

/* --------------------------------------------------------- back button */

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-back]');
  if (!btn) return;
  if (historyStack.length > 1) history.back();
  else navigate(btn.dataset.back, { replace: true });
});

/* ------------------------------------------- sidebar mode card (PC) */

// "Switch to club executive" / "Switch to student" at the bottom of the sidebar.
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-switch-role]');
  if (!btn) return;
  const role = btn.dataset.switchRole;
  if (role === 'exec' && !store.canUseExec()) {
    navigate('#/profile');
    return;
  }
  store.setRole(role);
  toast(role === 'exec' ? 'Switched to Club executive.' : 'Switched to Student view.', { type: 'info' });
  const target = role === 'exec' ? '#/dashboard' : '#/discover';
  if (location.hash === target) render(); else navigate(target);
});

/* ------------------------------------------- phone <-> PC layout change */

// Some screens have a separate PC layout. Redraw when the window crosses the
// breakpoint, except screens holding a half-filled form (their markup works
// at both sizes and only the CSS changes).
window.matchMedia(DESKTOP_QUERY).addEventListener('change', () => {
  const screen = ROUTES[currentRoute];
  if (screen && !screen.keepOnSync) refresh();
});

/* --------------------------------------------------------- skip link */

// The skip link cannot use a normal #main jump: the router owns the hash.
document.getElementById('skip-link')?.addEventListener('click', (e) => {
  e.preventDefault();
  (main.querySelector('.screen-title') || main).focus();
});

/* -------------------------------------------- broken poster -> colour block */

document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.matches && img.matches('img[data-fallback]')) img.remove();
}, true);

/* ---------------------------------------------------------- two-tab sync */

/**
 * The `storage` event fires in every *other* tab of the same site when
 * localStorage changes. The organiser tab edits an event or checks the
 * student in, and the student tab updates immediately, without a reload.
 */
function snapshotForNotices() {
  return { edits: store.get(KEYS.edits, {}), checkins: store.getCheckins() };
}
let lastSnapshot = null;

window.addEventListener('storage', (e) => {
  const key = store.keyFromStorageEvent(e);
  if (!key) return;
  const before = lastSnapshot;
  lastSnapshot = snapshotForNotices();

  // Tell the student about changes that matter to them.
  if (store.getRole() === 'student' && before) {
    if (key === KEYS.edits) {
      Object.entries(lastSnapshot.edits).forEach(([id, edit]) => {
        if (before.edits[id]?.updatedAt === edit.updatedAt) return;
        const ev = getEvent(id);
        if (ev && ev.update && (ev.isGoing || ev.isSaved)) {
          toast(`${ev.title}: ${ev.update.notes.join('; ') || 'new message from the organiser'}`, {
            type: 'info', action: 'View', onAction: () => navigate(`#/event/${id}`), duration: 9000,
          });
        }
      });
    }
    if (key === KEYS.checkins) {
      Object.keys(lastSnapshot.checkins).forEach((id) => {
        if (before.checkins[id]) return;
        const ev = getEvent(id);
        toast(`Checked in${ev ? ` at ${ev.title}` : ''}. New passport stamp!`, {
          action: 'See passport', onAction: () => navigate('#/passport'), duration: 9000,
        });
      });
    }
  }

  const screen = ROUTES[currentRoute];
  if (screen && screen.keepOnSync) {
    screen.onSync && screen.onSync(key);
  } else {
    refresh();
  }
});

/* --------------------------------------------------------------- start */

async function start() {
  // Optional: open index.html?role=exec&club=arts to start a tab as an organiser (demo/local mode).
  const params = new URLSearchParams(location.search);
  const demo = store.isDemoMode();
  if (!isFirebaseConfigured() || demo) {
    if (params.get('role') === 'exec' || params.get('role') === 'student') store.setRole(params.get('role'));
    if (params.get('club')) store.setExecClubId(params.get('club'));
  } else if (params.get('role') === 'student') {
    store.setRole('student');
  }

  setupOfflineBanner();
  initScrollFade();
  setupInstallPrompt();
  registerServiceWorker();
  showIOSInstallHint();

  main.innerHTML = '<p class="loading" role="status">Loading events…</p>';
  try {
    await loadData();
  } catch (err) {
    console.error(err);
    main.innerHTML = `
      <div class="stack">
        <h1 class="screen-title" tabindex="-1">Could not load events</h1>
        <p class="notice notice--error">Check your connection and try again. If you opened index.html directly from a folder, run it through a local server instead (see README).</p>
        <button type="button" class="btn btn--primary btn--block" id="retry">Try again</button>
      </div>`;
    document.getElementById('retry').addEventListener('click', start);
    return;
  }

  if (isFirebaseConfigured() && !demo && params.get('role') === 'exec' && store.canUseExec()) {
    store.setRole('exec');
    if (params.get('club') && store.getExecAuth().allowedClubs.includes(params.get('club'))) {
      store.setExecClubId(params.get('club'));
    }
  }

  let knownUpdates = new Map(getEvents().map((ev) => [ev.id, ev.update?.updatedAt || null]));
  onRemoteUpdate((kind, detail) => {
    // An executive checked this student in at the door, on their own phone.
    if (kind === 'checkin' && detail?.added) {
      const ev = getEvent(detail.eventId);
      toast(`Checked in${ev ? ` at ${ev.title}` : ''}. New passport stamp!`, {
        action: 'See passport', onAction: () => navigate('#/passport'), duration: 9000,
      });
    }
    if (kind === 'events' && store.getRole() === 'student') {
      getEvents().forEach((ev) => {
        const prev = knownUpdates.get(ev.id);
        const next = ev.update?.updatedAt || null;
        if (next && prev !== next && (ev.isGoing || ev.isSaved)) {
          toast(`${ev.title}: ${ev.update.notes.join('; ') || 'new message from the organiser'}`, {
            type: 'info', action: 'View', onAction: () => navigate(`#/event/${ev.id}`), duration: 9000,
          });
        }
      });
    }
    knownUpdates = new Map(getEvents().map((ev) => [ev.id, ev.update?.updatedAt || null]));
    const screen = ROUTES[currentRoute];
    if (screen && screen.keepOnSync) {
      screen.onSync && screen.onSync(kind);
    } else {
      refresh();
    }
  });

  lastSnapshot = snapshotForNotices();
  // Changes made in this tab update the snapshot too, so that only changes
  // coming from the other tab produce a notice.
  store.subscribe(() => { lastSnapshot = snapshotForNotices(); });
  window.addEventListener('hashchange', () => render());
  render();
}

start();
