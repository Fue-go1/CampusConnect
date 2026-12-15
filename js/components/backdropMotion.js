/**
 * backdropMotion.js
 * On the event page, the blurred poster background drifts slowly on its own.
 *
 * It moves by itself for more than five seconds, so the Pause / Play button on
 * the poster stops and starts it together with the poster's own animation
 * (WCAG 2.2.2 Pause, Stop, Hide; see initPosterMotion in posterMotion.js).
 * With "reduce motion" on, it starts still. Only the background moves: text,
 * buttons and the poster's place on the page stay where they are.
 */
const LOOP = 26000; // one full round, in ms

// Enlarged enough that the edges of the picture never come into view.
const at = (x, y, scale, turn) => ({ transform: `translate(${x}%, ${y}%) scale(${scale}) rotate(${turn}deg)`, easing: 'ease-in-out' });
const PATH = [
  at(0, 0, 1.7, 0),
  at(10, -8, 1.85, 4),
  at(-4, 9, 1.75, -3),
  at(-11, -5, 1.9, 3),
  at(0, 0, 1.7, 0),
];

let keptTime = 0; // the page is redrawn after an RSVP; carry on from the same place

/** Returns { play(), pause(), destroy() } for the background inside `root`, or null if there is none. */
export function setupBackdropMotion(root) {
  const pictures = [...root.querySelectorAll('.ebackdrop img')];
  if (!pictures.length || !('animate' in Element.prototype)) return null;
  // The background and the fade at the screen edges are copies, so they share one clock.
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
