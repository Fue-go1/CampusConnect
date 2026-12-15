/**
 * posterMotion.js
 * The featured posters with the animations from the group's Figma
 * file (keyframes copied from Figma's motion data):
 *  - Open Mic Night: the microphone tips back and sound echoes fade in (2 s loop)
 *  - Praise Thee: "A saviour has been born" is written in letter by letter,
 *    then "Luke 2:11" fades in (7 s loop)
 *  - Pixel Art Jam: the two sprites play their frames and spell runes drift, Marcille's
 *    mouth opens as she casts, and the new challenger breathes and blinks (3.3 s loop)
 * and two regular events, animated on their event detail screen only:
 *  - Hackathon Kick-off: columns of code fall like rain (8 s loop)
 *  - Christmas Carols and Karaoke: lights drift and fade in and out (8 s loop)
 *
 * Posters uploaded by club executives can use the last two as an effect
 * (POSTER_EFFECTS): drifting lights or code rain over their own picture.
 *
 * How it works: the flat poster PNG is shown as usual. On top sits a "stage"
 * in the poster's own 800 x 1030 coordinates (scaled to fit), holding only
 * the moving parts plus a small patch of background that hides their
 * still copy in the PNG. At rest (time 0, or the spec's `rest` time) the
 * stage looks exactly like the PNG, so a paused poster and a missing stage
 * look the same.
 *
 * Where they move: only on the event page. Cards in the feed and list
 * thumbnails show the still poster; opening an event plays its poster.
 *
 * Animations use the Web Animations API and are created paused.
 * initPosterMotion() plays a poster as soon as the event page opens (only
 * while it is on screen). The whole poster is its Pause / Play button, as in a
 * video player (WCAG 2.2.2 Pause, Stop, Hide). With "reduce motion" on in the
 * device settings, the poster starts paused until the user presses Play.
 */
import { icons } from './icons.js';

const A = 'posters/anim/';
const W = 800;  // poster width in Figma
const H = 1030; // poster height in Figma

/* ------------------------------------------------------------ helpers */

/** Absolutely positioned box in poster pixels. */
const box = (x, y, w, h, extra = '') => `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}`;

/** Image inside a clipping box, cropped from a sprite sheet with Figma's percentages. */
const crop = (src, { left = 0, top = 0, w = 100, h = 100 }, cls = '') =>
  `<img class="ap-img ${cls}" src="${A}${src}" alt="" style="left:${left}%;top:${top}%;width:${w}%;height:${h}%">`;

/**
 * Builds WAAPI keyframes from [offsetPercent, value, easing?] points.
 * `easing` applies to the segment that starts at that point (like CSS).
 */
function track(prop, points, format = (v) => v) {
  return points.map(([at, value, easing]) => ({
    offset: at / 100, [prop]: format(value), ...(easing ? { easing } : {}),
  }));
}

/** On/off opacity with instant switches: visible in each [from, to) range (percent). */
function blink(ranges, startVisible = false) {
  const points = [[0, startVisible ? 1 : 0]];
  ranges.forEach(([from, to]) => {
    if (from > 0) points.push([from, 0], [from, 1]);
    points.push(to < 100 ? [to, 1] : [100, 1]);
    if (to < 100) points.push([to, 0]);
  });
  if (points[points.length - 1][0] < 100) points.push([100, 0]);
  return track('opacity', points);
}

const EASE_IN_OUT = 'cubic-bezier(0.42, 0, 0.58, 1)';
const MIC_EASE = 'cubic-bezier(0.5, 0, 0.5, 1)'; // Figma's curve for the microphone swing

/* ---------------------------------------------------- Open Mic Night */

const openMic = {
  stage: () => `
    <!-- L-shaped patch: narrow at the top so it stays clear of the "Open" lettering -->
    <div class="ap-clip" style="${box(585, 204, 215, 165, 'background:#F7EDD3')}"></div>
    <div class="ap-clip" style="${box(506, 369, 294, 396, 'background:#F7EDD3')}">
      <img class="ap-img" src="${A}open-mic-ribbons.svg" alt="" style="${box(-506, 208, 800, 188)}">
    </div>
    <div class="ap-clip" style="${box(0, 0, 800, 765)}">
      <div class="ap-box" data-anim="mic" style="${box(458, 219, 312, 410, 'transform-origin:60.897% 59.756%')}">
        <img class="ap-img" src="${A}open-mic-mic.png" alt="" style="${box(0, 0, 342, 410)}">
        <div class="ap-clip" style="${box(255, -15, 77, 94)}">
          <img class="ap-img" data-anim="echo1" src="${A}open-mic-echo-inner.svg" alt="" style="left:11.69%;top:38.3%;width:42.86%;height:40.42%;opacity:0">
          <img class="ap-img" data-anim="echo2" src="${A}open-mic-echo-middle.svg" alt="" style="left:20.78%;top:22.34%;width:54.54%;height:47.87%;opacity:0">
          <img class="ap-img" data-anim="echo3" src="${A}open-mic-echo-outer.svg" alt="" style="left:31.17%;top:5.32%;width:63.64%;height:56.38%;opacity:0">
        </div>
      </div>
    </div>`,
  animations: () => {
    const echo = (start, half, full) => track('opacity', [
      [0, 0], [start, 0, 'ease-in'], [half, 0.44, 'ease-out'], [full, 1], [41.5, 1, EASE_IN_OUT], [72.5, 0], [100, 0],
    ]);
    return [
      { sel: 'mic', duration: 2000, keyframes: track('rotate', [[0, 0], [7.5, 0, MIC_EASE], [34, -10], [41.5, -10, MIC_EASE], [72.5, 0], [100, 0]], (v) => `${v}deg`) },
      { sel: 'echo1', duration: 2000, keyframes: echo(7.5, 21.545, 29.5) },
      { sel: 'echo2', duration: 2000, keyframes: echo(9.75, 23.795, 31.75) },
      { sel: 'echo3', duration: 2000, keyframes: echo(12, 26.045, 34) },
    ];
  },
};

/* -------------------------------------------------------- Praise Thee */

/*
 * "A saviour / has been born" is written out one letter at a time, each
 * fading in from a 3 px blur, then "Luke 2:11" fades in beneath it
 * (Figma text animations, one 7 s loop). The text is live HTML in the
 * poster's font (Grenze Gotisch Bold) over a patch of the painting, so it
 * lines up with the lettering in the PNG.
 */
const PRAISE_LOOP = 7000;
const LETTER_STEP = 175;   // stagger between letters (ms)
const LETTER_FADE = 250;   // each letter's fade (ms)
const VERSE_FADE = 1200;   // Bible reference fade (ms)
const LETTER_EASE = 'cubic-bezier(0, 0, 0.58, 1)';
const CALLIGRAPHY = ['A saviour', 'has been born'];

/** Letter i: hidden and blurred until its turn, then fades in and holds. */
function letterIn(i) {
  const from = (i * LETTER_STEP) / PRAISE_LOOP;
  const to = (i * LETTER_STEP + LETTER_FADE) / PRAISE_LOOP;
  const hidden = { opacity: 0, filter: 'blur(3px)' };
  const shown = { opacity: 1, filter: 'blur(0px)' };
  return [
    { offset: 0, ...hidden },
    { offset: from, ...hidden, easing: LETTER_EASE },
    { offset: to, ...shown },
    { offset: 1, ...shown },
  ];
}

const praiseThee = {
  // Shown while paused before the first play (and with reduced motion):
  // the moment every letter is in, which is what the flat PNG shows.
  rest: 18 * LETTER_STEP + LETTER_FADE,
  stage: () => {
    let n = 0;
    const lines = CALLIGRAPHY.map((line) => [...line]
      .map((ch) => (ch === ' ' ? ' ' : `<span data-anim="ch${n++}">${ch}</span>`)).join('')).join('<br>');
    return `
    <img class="ap-img" src="${A}praise-thee-sky.png" alt="" style="${box(120, 190, 560, 290)}">
    <div class="ap-box ap-praise" style="${box(40, 190, 720, 200, 'font-size:100px;line-height:100px')}">${lines}</div>
    <div class="ap-box ap-praise" data-anim="verse" style="${box(40, 410, 720, 68, 'font-size:46px;line-height:68px;color:#6B4F33')}">Luke 2:11</div>`;
  },
  animations: () => [
    ...Array.from({ length: 19 }, (_, i) => ({ sel: `ch${i}`, duration: PRAISE_LOOP, keyframes: letterIn(i) })),
    {
      sel: 'verse',
      duration: PRAISE_LOOP,
      keyframes: [{ offset: 0, opacity: 0, easing: EASE_IN_OUT }, { offset: VERSE_FADE / PRAISE_LOOP, opacity: 1 }, { offset: 1, opacity: 1 }],
    },
  ],
};

/* ------------------------------------------------------ Pixel Art Jam */

/*
 * Spell runes: crops of the "staff raised" sprite. Each fades in, drifts
 * away by (dx, dy) and fades out, twice per loop, starting at `start` (%).
 */
const RUNES = [
  { x: 123, y: 2, w: 17, h: 17, crop: { left: 0, top: -1035.29, w: 858.82, h: 1158.82 }, start: 8.485, dx: -8, dy: -6 },
  { x: 145, y: 2, w: 16, h: 13, crop: { left: -150, top: -1353.85, w: 912.5, h: 1515.38 }, start: 9.03, dx: -11, dy: -5 },
  { x: 161, y: 5, w: 16, h: 17, crop: { left: -300, top: -1035.29, w: 912.5, h: 1158.82 }, start: 9.576, dx: 14, dy: -4 },
  { x: 166, y: 26, w: 13, h: 8, crop: { left: -553.85, top: -2200, w: 1123.08, h: 2462.5 }, start: 10.121, dx: 8, dy: -6 },
  { x: 155, y: 35, w: 9, h: 11, crop: { left: -1066.67, top: -1600, w: 1622.22, h: 1790.91 }, start: 10.667, dx: -11, dy: -5 },
  { x: 166, y: 39, w: 11, h: 11, crop: { left: -1090.91, top: -1600, w: 1327.27, h: 1790.91 }, start: 11.212, dx: 14, dy: -4 },
];

function runeFade(s) {
  const points = [[0, 0]];
  [0, 50].forEach((half) => points.push(
    [s + half, 0, 'ease-out'], [s + half + 5.757, 1], [s + half + 13.333, 0.93, EASE_IN_OUT], [s + half + 27.273, 0],
  ));
  points.push([100, 0]);
  return track('opacity', points);
}
function runeDrift({ start: s, dx, dy }) {
  const half = `${(dx * 0.54).toFixed(2)}px ${dy * 0.5}px`;
  const full = `${dx}px ${dy}px`;
  const points = [[0, '0px 0px']];
  [0, 50].forEach((h) => points.push([s + h, '0px 0px'], [s + h + 11.818, half, 'ease-out'], [s + h + 27.273, full], [h + 49.99, full], [h + 50, '0px 0px']));
  points.pop();
  points.push([100, '0px 0px']);
  return track('translate', points);
}

// Card positions in the poster: roster cards start at (52, 523) with a
// 4px border, so their insides start at (56, 527) and (292, 527).
const pixelArtJam = {
  stage: () => `
    <div class="ap-clip ap-pixel" style="${box(56, 553, 216, 155, 'background:#C5BFED')}">
      <img class="ap-img" data-anim="arm1" src="${A}pixel-art-jam-arm-1.png" alt="" style="${box(-4, -26, 192, 192)}">
      <div class="ap-clip" data-anim="arm2" style="${box(-4, -26, 224, 192, 'opacity:0')}">
        ${crop('pixel-art-jam-arm-2.png', { left: -200, w: 300 })}
      </div>
    </div>
    <div class="ap-clip ap-pixel" style="${box(324, 527, 184, 181, 'background:#C5BFED')}">
      <div class="ap-clip" data-anim="lowered" style="${box(2, 3, 146, 173)}">${crop('pixel-art-jam-mage.png', { w: 200 })}</div>
      <div class="ap-clip" data-anim="lifting" style="${box(2, 3, 146, 173, 'opacity:0')}">${crop('pixel-art-jam-mage.png', { left: -100, w: 200 })}</div>
      <div class="ap-clip" data-anim="raised" style="${box(2, 3, 146, 173, 'opacity:0')}">${crop('pixel-art-jam-mage-raised.png', { h: 113.87 })}</div>
      <img class="ap-img" data-anim="eyes" src="${A}pixel-art-jam-mage-eyes.png" alt="" style="${box(47, 43, 22, 4, 'opacity:0')}">
      ${RUNES.map((r, i) => `<div class="ap-clip" data-anim="rune${i}" style="${box(r.x - 32, r.y, r.w, r.h, 'opacity:0')}">${crop('pixel-art-jam-mage-raised.png', r.crop)}</div>`).join('')}
    </div>
    <!-- Slot 03, the new challenger: idle, breathing in and blinking frames from a 3-frame sheet.
         The lavender patch hides the still sprite in the PNG (the breath frame is 1 px taller). -->
    <div class="ap-clip ap-pixel" style="${box(597, 545, 78, 156, 'background:#C5BFED')}">
      <div class="ap-clip" data-anim="chIdle" style="${box(0, 0, 78, 156)}">${crop('pixel-art-jam-challenger.png', { w: 300 })}</div>
      <div class="ap-clip" data-anim="chBreath" style="${box(0, 0, 78, 156, 'opacity:0')}">${crop('pixel-art-jam-challenger.png', { left: -100, w: 300 })}</div>
      <div class="ap-clip" data-anim="chBlink" style="${box(0, 0, 78, 156, 'opacity:0')}">${crop('pixel-art-jam-challenger.png', { left: -200, w: 300 })}</div>
    </div>`,
  animations: () => {
    // Arm sprite: frame 1 (100 ms), red edge blast (350 ms), frame 1 again (100 ms).
    const arm = [
      { sel: 'arm2', duration: 550, keyframes: blink([[18.18, 81.82]]) },
      { sel: 'arm1', duration: 550, keyframes: blink([[0, 18.18], [81.82, 100]], true) },
    ];
    // Mage: staff lowered, lifting, raised, lifting, lowered; twice per loop, with one blink.
    const mage = [
      { sel: 'lowered', duration: 3300, keyframes: blink([[0, 4.848], [42.121, 54.848], [92.121, 100]], true) },
      { sel: 'lifting', duration: 3300, keyframes: blink([[4.848, 8.485], [38.485, 42.121], [54.848, 58.485], [88.485, 92.121]]) },
      { sel: 'raised', duration: 3300, keyframes: blink([[8.485, 38.485], [58.485, 88.485]]) },
      { sel: 'eyes', duration: 3300, keyframes: blink([[75.152, 79.091]]) },
    ];
    const runes = RUNES.flatMap((r, i) => [
      { sel: `rune${i}`, duration: 3300, keyframes: runeFade(r.start) },
      { sel: `rune${i}`, duration: 3300, keyframes: runeDrift(r) },
    ]);
    // New challenger: one breath (1.0-2.4 s) and one blink (2.8-2.95 s) per 3.3 s loop.
    const challenger = [
      { sel: 'chIdle', duration: 3300, keyframes: blink([[0, 30.303], [72.727, 84.848], [89.394, 100]], true) },
      { sel: 'chBreath', duration: 3300, keyframes: blink([[30.303, 72.727]]) },
      { sel: 'chBlink', duration: 3300, keyframes: blink([[84.848, 89.394]]) },
    ];
    return [...arm, ...mage, ...runes, ...challenger];
  },
};

/* --------------------------------- Hackathon Kick-off and Carols posters */

/*
 * These two posters are regular (not featured) events, so they animate only
 * on the event detail screen (detailOnly). Their moving parts are drawn with
 * HTML and CSS, so they need no image files. The random values come from the
 * same seeded generator, in the same order, as the script that built the
 * Figma layers, so the app matches the Figma file. Export the PNGs with the
 * "Matrix rain" and "Firefly lights" layers hidden, or the still copy will
 * show under the moving one.
 */
const LOOP = 8000; // both loop every 8 s, as in Figma

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const htmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Build both layer lists once, in the generator order used in Figma.
const RAIN = [];
const LIGHTS = [];
(() => {
  const rnd = seeded(42);
  const glyphs = '01{}<>/=+*#;:$%&01010110'.split('');
  const lines = 32;
  const lh = 26;
  const L = lines * lh;
  for (let c = 0; c < 22; c++) {
    const col = [];
    for (let i = 0; i < lines; i++) col.push(rnd() < 0.25 ? ' ' : glyphs[Math.floor(rnd() * glyphs.length)]);
    const block = col.join('\n');
    const opacity = 0.18 + rnd() * 0.22;
    const dist = rnd() < 0.5 ? L : 2 * L;
    RAIN.push({ x: 12 + c * 36, y: -2 * L, text: [block, block, block].join('\n'), opacity, dist });
  }
  for (let i = 0; i < 20; i++) {
    const d = 10 + rnd() * 22;
    const x = 20 + rnd() * 740;
    const y = i < 5 ? 20 + rnd() * 120 : 330 + rnd() * 430;
    LIGHTS.push({
      d, x, y, phase: rnd() * 4, peak: 0.55 + rnd() * 0.4,
      ax: 6 + rnd() * 10, ay: 6 + rnd() * 12, phi: rnd() * Math.PI * 2,
    });
  }
})();

const hackathon = {
  detailOnly: true,
  // Rain covers the area above the details bar. It is faint over the title
  // and tagline (top 380 px) so they stay readable, and fades out at the bar.
  stage: () => `
    <div class="ap-clip ap-rain" style="${box(0, 0, W, 800)}">
      ${RAIN.map((r, i) => `<div class="ap-box ap-rain__col" data-anim="rain${i}" style="${box(r.x, r.y, 24, 2496, `opacity:${r.opacity.toFixed(3)}`)}">${htmlEsc(r.text)}</div>`).join('')}
    </div>`,
  animations: () => RAIN.map((r, i) => ({
    sel: `rain${i}`,
    duration: LOOP,
    keyframes: [{ translate: '0px 0px' }, { translate: `0px ${r.dist}px` }],
  })),
};

/** Opacity and drift of one light, sampled like the Figma keyframes. */
function firefly(l) {
  const frames = [];
  for (let s = 0; s <= 8; s += 0.5) {
    const opacity = l.peak * (0.5 - 0.5 * Math.cos((2 * Math.PI * (s - l.phase)) / 4));
    const tx = l.ax * Math.sin((2 * Math.PI * s) / 8 + l.phi);
    const ty = l.ay * Math.cos((2 * Math.PI * s) / 8 + l.phi);
    frames.push({ offset: s / 8, opacity: +opacity.toFixed(3), translate: `${tx.toFixed(2)}px ${ty.toFixed(2)}px`, easing: EASE_IN_OUT });
  }
  return frames;
}

const carols = {
  detailOnly: true,
  stage: () => `
    <div class="ap-clip" style="${box(0, 0, W, 800)}">
      ${LIGHTS.map((l, i) => `<div class="ap-box ap-firefly" data-anim="light${i}" style="${box(l.x, l.y, l.d, l.d, `opacity:${firefly(l)[0].opacity}`)}"></div>`).join('')}
    </div>`,
  animations: () => LIGHTS.map((l, i) => ({ sel: `light${i}`, duration: LOOP, keyframes: firefly(l) })),
};

/* ------------------------------------------------------------- public */

const POSTERS = {
  'posters/open-mic-night.png': openMic,
  'posters/praise-thee.png': praiseThee,
  'posters/pixel-art-jam.png': pixelArtJam,
  'posters/hackathon-kick-off.png': hackathon,
  'posters/christmas-carols-karaoke.png': carols,
};

/** Effects an executive can add to an uploaded poster (saved as ev.posterEffect). */
export const POSTER_EFFECTS = { lights: 'Drifting lights', rain: 'Code rain' };
const SPECS = { ...POSTERS, 'effect:lights': carols, 'effect:rain': hackathon };

/** True if this poster has its own animation from Figma. */
export const hasOwnMotion = (poster) => Boolean(POSTERS[poster]);

/** Which animation this event's poster uses: its own, the chosen effect, or ''. */
export function motionKey(ev) {
  if (!ev?.poster) return '';
  if (POSTERS[ev.poster]) return ev.poster;
  return Object.hasOwn(POSTER_EFFECTS, ev.posterEffect || '') ? `effect:${ev.posterEffect}` : '';
}

/**
 * True if this event's poster has Figma animations. Posters marked
 * detailOnly animate only when { detail: true } (the event detail screen),
 * so the Discover feed keeps motion for the featured events.
 */
export function hasMotion(ev, { detail = false } = {}) {
  const spec = SPECS[motionKey(ev)];
  return Boolean(spec && (!spec.detailOnly || detail));
}

/** The moving layers for this event's poster ('' if it has none). Decorative, so hidden from screen readers. */
export function posterStage(ev) {
  const spec = SPECS[motionKey(ev)];
  return spec ? `<div class="aposter__stage" aria-hidden="true">${spec.stage()}</div>` : '';
}

/**
 * Pause / Play button; initPosterMotion() shows it and sets its label.
 * On an animated poster it covers the whole poster. With { corner: true } it is
 * a small button in the corner, for a still poster whose page background moves:
 * a large Play button there would suggest that the poster itself plays.
 */
export function motionToggle({ corner = false } = {}) {
  return `<button type="button" class="motion-toggle${corner ? ' motion-toggle--corner' : ''}" data-motion-toggle="${corner ? 'background' : 'animation'}" hidden></button>`;
}

/**
 * Creates the (paused) animations for every animated poster inside `root`
 * and keeps each stage scaled to its poster's width.
 * Returns { play(posterEl), pause(posterEl), reset(posterEl), destroy() }.
 */
export function setupPosterMotion(root) {
  const posters = [...root.querySelectorAll('.aposter[data-motion]')];
  const anims = new Map();
  const fresh = new Set(); // posters not played since they were set up or reset
  const canAnimate = typeof Element !== 'undefined' && 'animate' in Element.prototype;

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
    entries.forEach((e) => {
      e.target.style.setProperty('--k', String(e.contentRect.width / W));
      e.target.classList.add('is-ready');
    });
  }) : null;

  posters.forEach((poster) => {
    ro?.observe(poster);
    const spec = SPECS[poster.dataset.motion];
    if (!spec || !canAnimate) { anims.set(poster, []); return; }
    const list = spec.animations().map(({ sel, duration, keyframes }) => {
      const el = poster.querySelector(`[data-anim="${sel}"]`);
      if (!el) return null;
      const a = el.animate(keyframes, { duration, iterations: Infinity, easing: 'linear' });
      a.pause();
      a.currentTime = spec.rest || 0;
      return a;
    }).filter(Boolean);
    anims.set(poster, list);
    if (spec.rest) fresh.add(poster);
  });

  const each = (poster, fn) => (anims.get(poster) || []).forEach(fn);
  return {
    // A poster resting mid-loop (spec.rest) starts its first play from the
    // beginning, so the reveal is seen in full.
    play: (poster) => {
      const restart = fresh.delete(poster);
      each(poster, (a) => { if (restart) a.currentTime = 0; a.play(); });
    },
    pause: (poster) => each(poster, (a) => a.pause()),
    /** Back to the rest frame, which matches the flat poster. */
    reset: (poster) => {
      const rest = SPECS[poster.dataset.motion]?.rest || 0;
      if (rest) fresh.add(poster);
      each(poster, (a) => { a.pause(); a.currentTime = rest; });
    },
    destroy() {
      ro?.disconnect();
      anims.forEach((list) => list.forEach((a) => a.cancel()));
      anims.clear();
    },
  };
}

/**
 * Runs the animated posters inside `root` for one screen (the event page):
 *  - the poster starts playing when the screen opens, unless the device
 *    asks for reduced motion;
 *  - it moves only while at least a quarter of it is on screen and the tab
 *    is visible (no hidden work, saves battery);
 *  - its Pause / Play button stops or restarts it for as long as the
 *    screen is open. While it plays, the button's icon hides again when the
 *    mouse has rested on the poster for a moment, so the poster can be watched.
 * `backdrop` is the event page's moving background, if any (backdropMotion.js);
 * the same button controls it. A choice to pause or play is kept while the user
 * stays on the page, because it is redrawn when someone RSVPs.
 * Returns a cleanup function for the screen to call when it is left.
 */
const choice = { page: '', playing: false };
const IDLE = 2200; // ms without mouse movement before the controls hide

export function initPosterMotion(root, backdrop = null) {
  const motion = setupPosterMotion(root);
  const posters = [...root.querySelectorAll('.aposter[data-motion]')];
  if (!posters.length && !backdrop) return () => motion.destroy();

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const page = window.location.hash;
  let playing = choice.page === page ? choice.playing : !reduce;
  if (choice.page !== page) choice.page = '';
  const visible = new Set();
  const toggles = [...root.querySelectorAll('[data-motion-toggle]')];

  const sync = () => {
    posters.forEach((p) => (playing && visible.has(p) && !document.hidden ? motion.play(p) : motion.pause(p)));
    if (playing && !document.hidden) backdrop?.play();
    else backdrop?.pause();
  };
  const label = () => toggles.forEach((b) => {
    b.hidden = false;
    b.classList.toggle('is-playing', playing);
    // The icon shows what a click does; the word shows what is happening now.
    b.innerHTML = `<span class="sr-only">${playing ? 'Pause' : 'Play'} ${b.dataset.motionToggle}. </span>
      <span class="motion-toggle__disc">${playing ? icons.pause : icons.play}</span>
      <span class="motion-toggle__status">${playing ? 'Playing' : 'Paused'}</span>`;
  });

  let idleTimer;
  const wake = () => {
    toggles.forEach((b) => b.classList.remove('is-idle'));
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => toggles.forEach((b) => b.classList.add('is-idle')), IDLE);
  };

  const onToggle = () => {
    playing = !playing;
    choice.page = page;
    choice.playing = playing;
    label();
    sync();
    wake();
  };
  toggles.forEach((b) => {
    b.addEventListener('click', onToggle);
    b.addEventListener('pointermove', wake);
  });

  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
      sync();
    }, { threshold: 0.25 })
    : null;
  if (io) posters.forEach((p) => io.observe(p));
  else posters.forEach((p) => visible.add(p));

  document.addEventListener('visibilitychange', sync);
  label();
  sync();
  wake();

  return () => {
    clearTimeout(idleTimer);
    io?.disconnect();
    document.removeEventListener('visibilitychange', sync);
    motion.destroy();
    backdrop?.destroy();
  };
}
