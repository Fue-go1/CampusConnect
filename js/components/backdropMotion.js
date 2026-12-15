/**
 * backdropMotion.js
 * On the event page, the blurred poster background moves, which gives the
 * page some depth:
 *  - With a mouse (PC): parallax. The background glides away from the mouse
 *    pointer and tilts a little, as if it sat further back than the page.
 *  - On touch screens there is no pointer to follow, so it drifts by itself
 *    in a 20-second loop.
 *
 * The Pause / Play button on the poster stops and starts it together with the
 * poster's own animation (WCAG 2.2.2 Pause, Stop, Hide; see initPosterMotion
 * in posterMotion.js). Paused, the background stays where it is. With
 * "reduce motion" on, it starts still. Only the background moves: text,
 * buttons and the poster stay where they are, so nothing the user is reading
 * or aiming at shifts.
 */
const SCALE = 1.8; // enlarged enough that the edges of the picture never come into view

/* ---- touch screens: drift by itself ---- */
const LOOP = 20000; // one full round, in ms
const at = (x, y, scale, turn) => ({ transform: `translate(${x}%, ${y}%) scale(${scale}) rotate(${turn}deg)`, easing: 'ease-in-out' });
const PATH = [
  at(0, 0, SCALE, 0),
  at(15, -12, 2.2, 6),
  at(-8, 14, 2.05, -5),
  at(-16, -9, 2.25, 5),
  at(0, 0, SCALE, 0),
];

/* ---- mouse: parallax ---- */
const REACH = 9;   // furthest the background moves from the centre, in % of the screen
const TILT = 3;    // furthest it turns, in degrees
const EASE = 650;  // time constant in ms: how quickly it catches up with the mouse

// Kept between redraws of the page (after an RSVP, for example), so the background does not jump.
let keptTime = 0;
const pos = { x: 0, y: 0 };
const goal = { x: 0, y: 0 };

/** Returns { play(), pause(), destroy() } for the background inside `root`, or null if there is none. */
export function setupBackdropMotion(root) {
  const pictures = [...root.querySelectorAll('.ebackdrop img')];
  if (!pictures.length) return null;
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) return parallax(pictures);
  return 'animate' in Element.prototype ? drift(pictures) : null;
}

/** The background and the fade at the screen edges are copies, so they always move together. */
function drift(pictures) {
  const anims = pictures.map((img) => {
    const a = img.animate(PATH, { duration: LOOP, iterations: Infinity });
    a.pause();
    a.currentTime = keptTime;
    return a;
  });
  const keep = () => { keptTime = (Number(anims[0].currentTime) || 0) % LOOP; };
  return {
    play() {
      if (anims[0].playState === 'running') return;
      const start = document.timeline.currentTime - keptTime;
      anims.forEach((a) => { a.play(); a.startTime = start; });
    },
    pause() {
      if (anims[0].playState !== 'running') return;
      keep();
      anims.forEach((a) => { a.pause(); a.currentTime = keptTime; });
    },
    destroy() {
      if (anims[0].playState === 'running') keep();
      anims.forEach((a) => a.cancel());
    },
  };
}

function parallax(pictures) {
  let playing = false;
  let frame = 0;
  let before = 0;

  const apply = () => pictures.forEach((img) => {
    img.style.transform = `translate(${pos.x.toFixed(3)}%, ${pos.y.toFixed(3)}%) scale(${SCALE}) rotate(${(pos.x / REACH * TILT).toFixed(3)}deg)`;
  });
  // No work is done while the background is at rest.
  const step = (time) => {
    const ms = Math.min(50, time - (before || time - 16));
    before = time;
    const part = 1 - Math.exp(-ms / EASE);
    pos.x += (goal.x - pos.x) * part;
    pos.y += (goal.y - pos.y) * part;
    apply();
    const moving = Math.abs(goal.x - pos.x) + Math.abs(goal.y - pos.y) > 0.01;
    frame = moving ? requestAnimationFrame(step) : 0;
    if (!moving) before = 0;
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    before = 0;
  };

  const onMove = (e) => {
    if (!playing || e.pointerType !== 'mouse') return;
    goal.x = (0.5 - e.clientX / window.innerWidth) * 2 * REACH;
    goal.y = (0.5 - e.clientY / window.innerHeight) * 2 * REACH;
    if (!frame) frame = requestAnimationFrame(step);
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  apply();

  return {
    play() {
      playing = true;
      if (goal.x !== pos.x || goal.y !== pos.y) frame ||= requestAnimationFrame(step);
    },
    // Stays where it is, and stops following the mouse.
    pause() {
      playing = false;
      stop();
      goal.x = pos.x;
      goal.y = pos.y;
    },
    destroy() {
      stop();
      window.removeEventListener('pointermove', onMove);
    },
  };
}
