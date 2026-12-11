# Posters

The three featured posters, exported from the group's Figma file (800 x 1030 px):

| File | Event |
| --- | --- |
| `open-mic-night.png` | Open Mic Night (The Writers Guild) |
| `praise-thee.png` | Praise Thee (Campus Fellowship) |
| `pixel-art-jam.png` | Pixel Art Jam (Creative Arts Collective) |

To replace one, export it again with the same file name. If a file is missing, the app shows the coloured category block instead, so nothing breaks.

## Animation layers (`anim/`)

The posters are animated in Figma, and `js/components/posterMotion.js` plays the same animations. `anim/` holds the parts that move, exported from the same Figma frames:

| File | Used for |
| --- | --- |
| `open-mic-mic.png`, `open-mic-echo-*.svg` | the microphone and its three sound arcs |
| `open-mic-ribbons.svg` | the ribbons behind the microphone (redrawn under it while it tilts) |
| `praise-thee-crowd.jpg` | the photo behind the letters (redrawn under them while they jiggle) |
| `praise-thee-letters.png` | the ten cut-out letters, as a 5 x 2 sprite sheet |
| `pixel-art-jam-arm-*.png` | the cybernetic arm: idle, and firing (3 frames) |
| `pixel-art-jam-mage*.png` | the mage: lowered and lifting (2 frames), raised, and the eyes for the blink |

The layers are positioned for the current poster designs. If you redesign a poster, remove its entry from `POSTERS` in `posterMotion.js` (the flat PNG then shows without animation) or export its layers again.

After changing a poster or a layer, bump the cache version in `service-worker.js` (see the main README).
