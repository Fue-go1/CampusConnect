/**
 * carousel.js
 * "Featured on campus": the three poster events, one slide at a time, at
 * the top of Discover. Each slide takes its colours from its poster, and
 * the poster on screen plays its Figma animation (posterMotion.js).
 *
 * Designed to avoid the usual carousel problems:
 *  - Always in the user's control: swipe or scroll on a phone or trackpad,
 *    Previous / Next buttons, and one dot per slide.
 *  - It advances by itself every 7 seconds, but stops for good as soon as
 *    the user moves it, and waits while the pointer or keyboard focus is
 *    inside it.
 *  - A visible Pause button stops both the slideshow and the poster
 *    animations (WCAG 2.2.2 Pause, Stop, Hide). With "reduce motion"
 *    switched on in the device settings, everything starts paused.
 *  - Slides that are off screen are `inert`, so Tab never lands on a hidden
 *    link. Manual changes are announced to screen readers; automatic ones
 *    are not (WAI-ARIA carousel pattern).
 *
 * On phones the slides are "flying cards" (styles.css): the card in the
 * middle stands upright, the previous one flies off to the left, tilted
 * and tucked behind, and the next one waits faintly on the right. That
 * motion is a CSS scroll-driven animation tied to the track's scroll
 * position, so it follows the finger exactly and needs no code here.
 * Tapping a card that peeks in at the side brings it to the middle.
 */
import { esc, formatWhen } from '../utils.js';
import { icons } from './icons.js';
import { animatedPoster, posterTheme, setupPosterMotion } from './posterMotion.js';

const AUTO_MS = 7000;

function slide(ev, i, n) {
  const t = posterTheme(ev);
  return `
    <div class="carousel__slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${n}"
      style="--slide-bg:${t.bg};--slide-fg:${t.fg};--slide-muted:${t.muted}" ${i ? 'inert' : ''}>
      <div class="carousel__body">
      <div class="carousel__poster">${animatedPoster(ev)}</div>
      <div class="carousel__info">
        <p class="carousel__kicker">${esc(ev.club?.name || 'Featured')}</p>
        <h3 class="carousel__title"><a class="stretched-link" href="#/event/${encodeURIComponent(ev.id)}">${esc(ev.title)}</a></h3>
        <p class="carousel__meta">${esc(formatWhen(ev))}</p>
        <p class="carousel__meta">${esc(ev.venue)}</p>
        <p class="carousel__going">${ev.going} going${ev.isGoing ? ' · including you' : ''}</p>
        <span class="carousel__cta" aria-hidden="true">See event${icons.chevronRight}</span>
      </div>
      </div>
    </div>`;
}

/**
 * @param {object[]} events   featured events (enriched, from data.js)
 * @param {object}   options  { headingClass } class for the "Featured on campus" heading
 */
export function featuredCarousel(events, { headingClass = 'section-title' } = {}) {
  const n = events.length;
  if (!n) return '';
  return `
  <section class="carousel" aria-roledescription="carousel" aria-labelledby="featured-title">
    <div class="carousel__head">
      <h2 class="${headingClass}" id="featured-title">Featured on campus</h2>
      <button type="button" class="carousel__toggle" data-toggle>${icons.pause}<span>Pause</span></button>
    </div>
    <div class="carousel__track" id="featured-track" tabindex="-1">
      ${events.map((ev, i) => slide(ev, i, n)).join('')}
    </div>
    ${n > 1 ? `
    <div class="carousel__controls">
      <button type="button" class="carousel__arrow" data-step="-1" aria-controls="featured-track" aria-label="Previous event">${icons.chevronLeft}</button>
      <div class="carousel__dots" role="group" aria-label="Choose an event">
        ${events.map((ev, i) => `<button type="button" class="carousel__dot" data-dot="${i}" aria-controls="featured-track" aria-label="${esc(ev.title)}" ${i ? '' : 'aria-current="true"'}></button>`).join('')}
      </div>
      <button type="button" class="carousel__arrow" data-step="1" aria-controls="featured-track" aria-label="Next event">${icons.chevronRight}</button>
    </div>` : ''}
    <p class="sr-only" aria-live="polite" data-status></p>
  </section>`;
}

/** Wires up a carousel rendered by featuredCarousel(). Returns a cleanup function. */
export function initCarousel(root) {
  const el = root.querySelector('.carousel');
  if (!el) return () => {};
  const track = el.querySelector('.carousel__track');
  const slides = [...el.querySelectorAll('.carousel__slide')];
  const dots = [...el.querySelectorAll('[data-dot]')];
  const toggle = el.querySelector('[data-toggle]');
  const status = el.querySelector('[data-status]');
  const motion = setupPosterMotion(el);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const posterAt = (i) => slides[i]?.querySelector('.aposter[data-motion]');

  let index = 0;
  let playing = !reduce;   // poster animations + slideshow
  let autoAdvance = !reduce && slides.length > 1;
  let holding = false;     // pointer or focus inside: wait
  let raf = 0;
  let pending = -1;        // slide a button scroll is heading to

  const updateToggle = () => {
    toggle.innerHTML = playing
      ? `${icons.pause}<span>Pause</span><span class="sr-only"> slideshow and poster animations</span>`
      : `${icons.play}<span>Play</span><span class="sr-only"> slideshow and poster animations</span>`;
  };

  function setActive(i, { announce = false } = {}) {
    if (i === index && !announce) return;
    const prev = posterAt(index);
    if (prev && i !== index) motion.reset(prev);
    index = i;
    slides.forEach((s, j) => { s.inert = j !== i; });
    dots.forEach((d, j) => (j === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    const cur = posterAt(i);
    if (cur && playing && !document.hidden) motion.play(cur);
    if (announce) status.textContent = `${i + 1} of ${slides.length}: ${slides[i].querySelector('.carousel__title').textContent.trim()}`;
  }

  function go(i, { manual = false } = {}) {
    const n = slides.length;
    const next = ((i % n) + n) % n;
    if (manual) autoAdvance = false;
    pending = Math.abs(track.scrollLeft - slides[next].offsetLeft) > 1 ? next : -1;
    track.scrollTo({ left: slides[next].offsetLeft, behavior: reduce ? 'auto' : 'smooth' });
    setActive(next, { announce: manual });
  }

  // Swiping or scrolling the track: follow it, and stop the slideshow.
  const onScroll = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
      // A button scroll passes the slides in between: don't wake those up.
      if (pending >= 0) { if (i === pending) pending = -1; return; }
      if (i !== index && slides[i]) setActive(i);
    });
  };
  const stopAuto = () => { autoAdvance = false; pending = -1; };
  track.addEventListener('scroll', onScroll, { passive: true });
  track.addEventListener('pointerdown', stopAuto);
  track.addEventListener('wheel', stopAuto, { passive: true });
  track.addEventListener('touchstart', stopAuto, { passive: true });

  el.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => go(index + Number(b.dataset.step), { manual: true })));
  dots.forEach((d) => d.addEventListener('click', () => go(Number(d.dataset.dot), { manual: true })));

  // Phone: a tap beside the middle card, on a card peeking in, goes to it.
  // (Off-screen slides are inert, so the tap lands on the current slide.)
  track.addEventListener('click', (e) => {
    const body = slides[index].querySelector('.carousel__body');
    if (!body || body.contains(e.target) || getComputedStyle(body).display === 'contents') return;
    const r = body.getBoundingClientRect();
    if (e.clientX < r.left && index > 0) go(index - 1, { manual: true });
    else if (e.clientX > r.right && index < slides.length - 1) go(index + 1, { manual: true });
  });

  toggle.addEventListener('click', () => {
    playing = !playing;
    const cur = posterAt(index);
    if (playing) {
      autoAdvance = slides.length > 1;
      if (cur) motion.play(cur);
    } else if (cur) {
      motion.pause(cur);
    }
    updateToggle();
  });

  // Wait while the user is pointing at or tabbing through the carousel.
  el.addEventListener('pointerenter', () => { holding = true; });
  el.addEventListener('pointerleave', () => { holding = false; });
  el.addEventListener('focusin', () => { holding = true; });
  el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) holding = false; });

  const timer = window.setInterval(() => {
    if (autoAdvance && playing && !holding && !document.hidden) go(index + 1);
  }, AUTO_MS);

  // Save battery: no animation while the tab is in the background.
  const onVisibility = () => {
    const cur = posterAt(index);
    if (!cur) return;
    if (document.hidden) motion.pause(cur);
    else if (playing) motion.play(cur);
  };
  document.addEventListener('visibilitychange', onVisibility);

  updateToggle();
  setActive(0, { announce: false });
  if (playing && posterAt(0)) motion.play(posterAt(0));

  return () => {
    window.clearInterval(timer);
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVisibility);
    motion.destroy();
  };
}
