/**
 * tour.js
 * Two guided tours for new students:
 *
 *   1. Navigation tour — six steps pointing out the five main screens.
 *      Runs automatically the first time a student reaches Discover.
 *      Its final step offers a button to continue into the RSVP tour.
 *
 *   2. RSVP tour — five steps that walk through how to find an event,
 *      RSVP, show the check-in code at the door, and earn a stamp.
 *      Navigates the app as it explains each step.
 *
 * Both tours can be restarted from the Tour button on the Profile screen.
 * Tour state: store.get(KEYS.tour, {}).done === true once fully seen.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { isDesktop } from '../utils.js';

/* ---------------------------------------------------------------- helpers */

function navLink(route) {
  const nav = isDesktop() ? document.getElementById('side-nav') : document.getElementById('bottom-nav');
  return nav?.querySelector(`a[href="#/${route}"]`) || null;
}

/** Returns the href of the first event card in the Discover feed, or null. */
function firstEventHref() {
  const a = document.querySelector('#main .dgrid a.stretched-link, #main .drows a.stretched-link, #main a.stretched-link');
  return a?.getAttribute('href') || null;
}

/* --------------------------------------------------------------- step lists */

/*
 * NAV_STEPS: overview of the app's main screens.
 * target may be a function (() => Element | null) or null.
 * nextLabel: custom label for the primary button on this step.
 * onNext: called instead of advance() when the primary button is clicked.
 * navigateOnNext: hash (or () => hash) to navigate to before showing the
 *   next step. Used by RSVP_STEPS.
 */
const NAV_STEPS = [
  {
    target: null,
    title: 'Welcome to CampusConnect',
    body: "Here's a quick look at the main screens. Takes about 30 seconds, or tap Skip.",
  },
  {
    target: () => navLink('discover'),
    title: 'Discover',
    body: 'Browse events ranked by your interests and filtered around your class timetable.',
  },
  {
    target: () => navLink('clubs'),
    title: 'Clubs',
    body: 'Follow clubs to stay updated on what they are planning.',
  },
  {
    target: () => navLink('my-events'),
    title: 'My events',
    body: "Find events you've RSVP'd to or saved for later.",
  },
  {
    target: () => navLink('passport'),
    title: 'Passport',
    body: 'Collect a stamp each time you check in at an event.',
  },
  {
    target: () => navLink('profile'),
    title: 'Profile',
    body: 'Update your interests and timetable here any time.',
    nextLabel: 'RSVP walkthrough',
    onNext: () => switchTo(RSVP_STEPS),
  },
];

/*
 * RSVP_STEPS: how to find an event, RSVP, check in and earn a stamp.
 * navigateOnNext navigates before rendering the next step, so the app
 * is on the right screen when the spotlight looks for its target.
 */
const RSVP_STEPS = [
  {
    target: null,
    title: 'How to earn a stamp',
    body: "Now let's walk through how to RSVP to an event and collect your first passport stamp.",
    navigateOnNext: '#/discover',
  },
  {
    target: () => document.querySelector('#main .dgrid > li, #main .drows > li'),
    title: '1. Find an event',
    body: 'Events here are ranked to match your interests. Tap any event to open it and see the details.',
    navigateOnNext: firstEventHref,
  },
  {
    target: () => document.querySelector('.sticky-cta, .ebar, .dactions'),
    title: '2. Tap Going',
    body: "Tap Going on the event page to RSVP. The organiser will know you're coming and your spot is noted.",
    navigateOnNext: '#/my-events',
  },
  {
    target: () => document.querySelector('#main li:first-child'),
    title: '3. Show your code at the door',
    body: "Your RSVP'd events appear here. Each one has a personal QR code — open it and show the code when you arrive.",
    navigateOnNext: '#/passport',
  },
  {
    target: () => document.querySelector('#main .stamp-grid, #main .pstats, #main .empty') || document.getElementById('main'),
    title: '4. Collect your stamp',
    body: "Once an organiser scans your code, a stamp appears here. That's your first one — good luck!",
  },
];

/* --------------------------------------------------------------- state */

let activeSteps = NAV_STEPS;
let currentStep = 0;
let overlay = null;
let onResize = null;

/* --------------------------------------------------------------- public */

/** True if the nav tour should auto-start (not yet seen, student role). */
export function shouldShowTour() {
  return store.getRole() === 'student' && !store.get(KEYS.tour, {}).done;
}

/** Starts the navigation tour. No-ops if a tour is already running. */
export function startTour() {
  if (overlay) return;
  activeSteps = NAV_STEPS;
  currentStep = 0;
  mount();
  renderStep();
}

/* --------------------------------------------------------------- internal */

/** Swap to a different step list without tearing down the overlay. */
function switchTo(steps) {
  activeSteps = steps;
  currentStep = 0;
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
  if (!overlay) return;
  const s = activeSteps[currentStep];
  const total = activeSteps.length;
  const isFirst = currentStep === 0;
  const isLast = currentStep === total - 1;
  const tip = overlay.querySelector('.tour__tip');
  const nextLabel = s.nextLabel || (isFirst ? 'Start' : isLast ? 'Done' : 'Next');

  tip.innerHTML = `
    <div class="tour__tip-hd">
      ${!isFirst ? `<span class="tour__count">${currentStep + 1} of ${total}</span>` : '<span></span>'}
      <button type="button" class="tour__skip" id="tour-skip">Skip</button>
    </div>
    <h2 class="tour__title">${s.title}</h2>
    <p class="tour__body">${s.body}</p>
    <div class="tour__btns">
      ${currentStep > 0 ? '<button type="button" class="btn btn--secondary btn--small" id="tour-prev">Back</button>' : ''}
      <button type="button" class="btn btn--primary btn--small" id="tour-next">${nextLabel}</button>
    </div>`;

  tip.querySelector('#tour-skip').addEventListener('click', dismiss);
  tip.querySelector('#tour-next').addEventListener('click', advance);
  tip.querySelector('#tour-prev')?.addEventListener('click', retreat);

  requestAnimationFrame(() => {
    position();
    overlay?.querySelector('#tour-next')?.focus();
  });
}

function position() {
  if (!overlay) return;
  const s = activeSteps[currentStep];
  const veil = overlay.querySelector('.tour__veil');
  const spot = overlay.querySelector('.tour__spot');
  const tip = overlay.querySelector('.tour__tip');
  const rawTarget = s.target;
  const target = rawTarget ? (typeof rawTarget === 'function' ? rawTarget() : rawTarget) : null;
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
    tx = r.right + GAP;
    ty = r.top + (r.height - th) / 2;
  } else {
    tx = (window.innerWidth - tw) / 2;
    ty = r.top - th - GAP;
  }

  tx = Math.max(16, Math.min(tx, window.innerWidth - tw - 16));
  ty = Math.max(16, Math.min(ty, window.innerHeight - th - 16));
  tip.style.cssText = `width:${tw}px;left:${tx}px;top:${ty}px`;
}

function advance() {
  if (!overlay) return;
  const s = activeSteps[currentStep];
  const isLast = currentStep === activeSteps.length - 1;

  if (isLast) {
    if (s.onNext) s.onNext(); else dismiss();
    return;
  }

  // Navigate to a new screen before showing the next step, if requested.
  const navTarget = s.navigateOnNext;
  const hash = typeof navTarget === 'function' ? navTarget() : navTarget;
  currentStep++;

  if (hash) {
    location.hash = hash;
    setTimeout(renderStep, 350);
  } else {
    renderStep();
  }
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
