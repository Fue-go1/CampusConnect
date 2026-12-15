/**
 * backdropParallax.js
 * On the event page, the blurred poster background drifts slowly away from the
 * mouse pointer, which gives the page a little depth.
 *
 * - Mouse only: touch screens have no pointer to follow.
 * - Off when the device asks for reduced motion (WCAG 2.3.3), and it stops if
 *   that setting is turned on while the page is open.
 * - Only the background moves. Text, buttons and the poster stay still, so
 *   nothing the user is reading or aiming at shifts.
 * - No work is done while the background is at rest.
 */
const REACH = 45;  // furthest the background moves from the centre, in px
const EASE = 2200; // time constant in ms: higher is slower

// Kept between redraws of the page (after an RSVP, for example), so the background does not jump.
const pos = { x: 0, y: 0 };
const goal = { x: 0, y: 0 };

/** Starts the effect inside `root`. Returns a cleanup function. */
export function initBackdropParallax(root) {
  const layers = [...root.querySelectorAll('.ebackdrop')];
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!layers.length || !mouse.matches) return () => {};

  let frame = 0;
  let before = 0;
  // Both layers (the background and the fade at the screen edges) move together.
  const apply = () => layers.forEach((el) => {
    el.style.setProperty('--drift-x', `${pos.x.toFixed(2)}px`);
    el.style.setProperty('--drift-y', `${pos.y.toFixed(2)}px`);
  });

  const step = (time) => {
    const ms = Math.min(50, time - (before || time - 16));
    before = time;
    const part = 1 - Math.exp(-ms / EASE);
    pos.x += (goal.x - pos.x) * part;
    pos.y += (goal.y - pos.y) * part;
    apply();
    const moving = Math.abs(goal.x - pos.x) + Math.abs(goal.y - pos.y) > 0.2;
    frame = moving ? requestAnimationFrame(step) : 0;
    if (!moving) before = 0;
  };

  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || reduce.matches) return;
    goal.x = (0.5 - e.clientX / window.innerWidth) * 2 * REACH;
    goal.y = (0.5 - e.clientY / window.innerHeight) * 2 * REACH;
    if (!frame) frame = requestAnimationFrame(step);
  };
  const onReduce = () => {
    if (!reduce.matches) return;
    cancelAnimationFrame(frame);
    frame = 0;
    before = 0;
    pos.x = pos.y = goal.x = goal.y = 0;
    apply();
  };

  onReduce();
  if (!reduce.matches) {
    apply();
    if (goal.x !== pos.x || goal.y !== pos.y) frame = requestAnimationFrame(step);
  }
  window.addEventListener('pointermove', onMove, { passive: true });
  reduce.addEventListener('change', onReduce);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onMove);
    reduce.removeEventListener('change', onReduce);
  };
}
