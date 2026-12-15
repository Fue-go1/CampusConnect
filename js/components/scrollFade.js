/**
 * scrollFade.js
 * A soft fade at the top and bottom of the screen while scrolling, so content
 * melts away at the edge instead of being cut off. It also hints that there is
 * more to see in that direction.
 *
 * The fade is a copy of the page background on top of the content, masked to
 * two short strips (css/styles.css ".edge-fade"). This file only sets how
 * visible each strip is: none at the very top or end of the page, growing over
 * the first few pixels of scrolling. The bottom strip sits above whichever bar
 * is fixed to the bottom of the screen.
 */
const RAMP = 48; // pixels of scrolling until a fade is fully visible

export function initScrollFade() {
  const root = document.documentElement;
  const last = {};
  const set = (name, value) => {
    if (last[name] === value) return;
    last[name] = value;
    root.style.setProperty(name, value);
  };

  /** Height covered by bars fixed to the bottom of the screen. */
  const barHeight = () => {
    let top = window.innerHeight;
    document.querySelectorAll('.bottom-nav, .sticky-cta, .setup-actions').forEach((bar) => {
      if (!['fixed', 'sticky'].includes(getComputedStyle(bar).position)) return;
      const box = bar.getBoundingClientRect();
      if (box.height && box.bottom <= window.innerHeight + 1) top = Math.min(top, box.top);
    });
    return Math.max(0, Math.round(window.innerHeight - top));
  };

  let queued = false;
  const update = () => {
    queued = false;
    const above = window.scrollY;
    const below = root.scrollHeight - window.innerHeight - above;
    const strength = (px) => Math.min(1, Math.max(0, px / RAMP)).toFixed(2);
    set('--fade-top', strength(above));
    set('--fade-bottom', strength(below));
    set('--fade-bar', `${barHeight()}px`);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  // Screens are redrawn inside <main>, which changes its height.
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(queue).observe(document.getElementById('main'));
  window.addEventListener('hashchange', queue);
  queue();
}
