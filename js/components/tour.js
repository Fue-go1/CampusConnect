/**
 * tour.js
 * One-time guided tour for new students. Triggers automatically the first
 * time a student reaches Discover; can be relaunched from the Tour button
 * on the Profile screen.
 *
 * Tour state is stored under KEYS.tour in localStorage: { done: true }.
 * shouldShowTour() checks the flag for the auto-trigger; startTour() can
 * be called directly at any time (e.g. from Profile) regardless of the flag.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { isDesktop } from '../utils.js';

const STEPS = [
  {
    id: 'welcome',
    target: null,
    title: 'Welcome to CampusConnect',
    body: 'Here\'s a quick look at what\'s here. Takes about 30 seconds, or tap Skip to explore yourself.',
  },
  {
    id: 'discover',
    target: 'discover',
    title: 'Discover',
    body: 'Browse events ranked by your interests and filtered around your class timetable.',
  },
  {
    id: 'clubs',
    target: 'clubs',
    title: 'Clubs',
    body: 'Follow clubs to stay updated on what they are planning.',
  },
  {
    id: 'my-events',
    target: 'my-events',
    title: 'My events',
    body: 'Find events you have RSVP\'d to or saved for later.',
  },
  {
    id: 'passport',
    target: 'passport',
    title: 'Passport',
    body: 'Collect a stamp each time you check in at an event.',
  },
  {
    id: 'profile',
    target: 'profile',
    title: 'Profile',
    body: 'Update your interests and timetable here any time.',
  },
];

function navAnchor(route) {
  const nav = isDesktop() ? document.getElementById('side-nav') : document.getElementById('bottom-nav');
  return nav?.querySelector(`a[href="#/${route}"]`) || null;
}

/** Returns true if the tour should auto-start (not yet seen, student role). */
export function shouldShowTour() {
  return store.getRole() === 'student' && !store.get(KEYS.tour, {}).done;
}

let overlay = null;
let currentStep = 0;
let onResize = null;

/** Starts the tour overlay. No-ops if the tour is already running. */
export function startTour() {
  if (overlay) return;
  currentStep = 0;
  mount();
  renderStep();
}

function mount() {
  overlay = document.createElement('div');
  overlay.className = 'tour';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'App tour');
  overlay.innerHTML = `
    <div class="tour__veil" aria-hidden="true"></div>
    <div class="tour__spot" aria-hidden="true"></div>
    <div class="tour__tip"></div>`;
  document.body.appendChild(overlay);

  overlay.addEventListener('keydown', handleKey);
  onResize = () => position();
  window.addEventListener('resize', onResize);
}

function handleKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); dismiss(); return; }
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); advance(); return; }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); retreat(); return; }
  if (e.key === 'Tab') {
    const btns = [...overlay.querySelectorAll('.tour__tip button')];
    if (!btns.length) return;
    const [first, last] = [btns[0], btns[btns.length - 1]];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

function renderStep() {
  const s = STEPS[currentStep];
  const total = STEPS.length;
  const isFirst = currentStep === 0;
  const isLast = currentStep === total - 1;
  const tip = overlay.querySelector('.tour__tip');

  tip.innerHTML = `
    <div class="tour__tip-hd">
      ${!isFirst ? `<span class="tour__count">${currentStep + 1} of ${total}</span>` : '<span></span>'}
      <button type="button" class="tour__skip" id="tour-skip">Skip tour</button>
    </div>
    <h2 class="tour__title">${s.title}</h2>
    <p class="tour__body">${s.body}</p>
    <div class="tour__btns">
      ${currentStep > 0 ? '<button type="button" class="btn btn--secondary btn--small" id="tour-prev">Back</button>' : ''}
      <button type="button" class="btn btn--primary btn--small" id="tour-next">
        ${isFirst ? 'Start' : isLast ? 'Done' : 'Next'}
      </button>
    </div>`;

  tip.querySelector('#tour-skip').addEventListener('click', dismiss);
  tip.querySelector('#tour-next').addEventListener('click', isLast ? dismiss : advance);
  tip.querySelector('#tour-prev')?.addEventListener('click', retreat);

  // Position after the browser has laid out the tip content.
  requestAnimationFrame(() => {
    position();
    overlay?.querySelector('#tour-next')?.focus();
  });
}

function position() {
  if (!overlay) return;
  const s = STEPS[currentStep];
  const veil = overlay.querySelector('.tour__veil');
  const spot = overlay.querySelector('.tour__spot');
  const tip = overlay.querySelector('.tour__tip');
  const target = s.target ? navAnchor(s.target) : null;
  const PAD = 8;

  if (!target) {
    veil.hidden = false;
    spot.hidden = true;
    const tw = Math.min(300, window.innerWidth - 40);
    const th = tip.offsetHeight || 190;
    tip.style.cssText = `width:${tw}px;left:${(window.innerWidth - tw) / 2}px;top:${Math.max(16, (window.innerHeight - th) / 2)}px`;
    return;
  }

  veil.hidden = true;
  spot.hidden = false;

  const r = target.getBoundingClientRect();
  spot.style.cssText = `top:${r.top - PAD}px;left:${r.left - PAD}px;width:${r.width + PAD * 2}px;height:${r.height + PAD * 2}px`;

  const tw = Math.min(280, window.innerWidth - 32);
  const th = tip.offsetHeight || 160;
  const GAP = 14;
  let tx, ty;

  if (isDesktop()) {
    // Side nav is on the left; place the tip to its right.
    tx = r.right + GAP;
    ty = r.top + (r.height - th) / 2;
  } else {
    // Bottom nav: place the tip above the highlighted item, centred.
    tx = (window.innerWidth - tw) / 2;
    ty = r.top - th - GAP;
  }

  tx = Math.max(16, Math.min(tx, window.innerWidth - tw - 16));
  ty = Math.max(16, Math.min(ty, window.innerHeight - th - 16));
  tip.style.cssText = `width:${tw}px;left:${tx}px;top:${ty}px`;
}

function advance() {
  if (currentStep < STEPS.length - 1) { currentStep++; renderStep(); } else dismiss();
}

function retreat() {
  if (currentStep > 0) { currentStep--; renderStep(); }
}

function dismiss() {
  store.set(KEYS.tour, { done: true });
  overlay?.remove();
  overlay = null;
  if (onResize) { window.removeEventListener('resize', onResize); onResize = null; }
}
