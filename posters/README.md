# Posters

Every event's poster, exported from the group's Figma file (Mobile page, 800 x 1030 px, PNG at 1x). The first three are the featured events.

| File | Event | Figma frame |
| --- | --- | --- |
| `open-mic-night.png` | Open Mic Night (The Writers Guild) | Open Mic Night |
| `praise-thee.png` | Praise Thee (Campus Fellowship) | Praise Thee |
| `pixel-art-jam.png` | Pixel Art Jam (Creative Arts Collective) | Pixel Art Jam |
| `intro-to-ux-design.png` | Intro to UX Design | Poster · Intro to UX Design |
| `cv-clinic.png` | CV Clinic | Poster · CV Clinic |
| `public-speaking-workshop.png` | Public Speaking Workshop | Poster · Public Speaking Workshop |
| `pitch-practice-night.png` | Pitch Practice Night | Poster · Pitch Practice Night |
| `basketball-pick-up-games.png` | Basketball Pick-up Games | Poster · Basketball Pick-up Games |
| `employer-talk-fintech.png` | Employer Talk: Working in Fintech | Poster · Employer Talk: Working in Fintech |
| `debate-ai-assignments.png` | Debate: Should AI Write Your Assignments? | Poster · Debate: Should AI Write Your Assignments? |
| `hackathon-kick-off.png` | Hackathon Kick-off | Poster · Hackathon Kick-off (hide "Matrix rain" before exporting) |
| `five-a-side-football.png` | Five-a-side Football Tournament | Poster · Five-a-side Football Tournament |
| `photography-walk.png` | Photography Walk | Poster · Photography Walk |
| `founder-fireside-chat.png` | Founder Fireside Chat | Poster · Founder Fireside Chat |
| `christmas-carols-karaoke.png` | Christmas Carols and Karaoke | Poster · Christmas Carols and Karaoke (hide "Firefly lights" before exporting) |

The twelve regular-event posters use photos from Unsplash; each poster credits its photographer in the footer.

To replace one, export it again with the same file name. If a file is missing, the app shows the coloured category block instead, so nothing breaks.

## Animation layers (`anim/`)

The featured posters are animated in Figma, and `js/components/posterMotion.js` plays the same animations. Hackathon Kick-off (code rain) and Christmas Carols and Karaoke (drifting lights) are also animated, but only on their event detail screen, so the Discover feed keeps motion for the featured events. Their moving parts are drawn in HTML and CSS, so they have no files in `anim/`. Export those two PNGs with the moving layer hidden, or a still copy shows under the animation. `anim/` holds the parts that move, exported from the same Figma frames:

| File | Used for |
| --- | --- |
| `open-mic-mic.png`, `open-mic-echo-*.svg` | the microphone and its three sound arcs |
| `open-mic-ribbons.svg` | the ribbons behind the microphone (redrawn under it while it tilts) |
| `praise-thee-sky.png` | the painting behind "A saviour has been born" and "Luke 2:11", without the text (the text is drawn live in the poster's font and revealed letter by letter) |
| `pixel-art-jam-arm-*.png` | the cybernetic arm: idle, and firing (3 frames) |
| `pixel-art-jam-mage*.png` | the mage: lowered and lifting (2 frames, mouth closed), raised (mouth open, casting), and the eyes for the blink |
| `pixel-art-jam-challenger.png` | the new challenger in slot 03: idle, breathing in, blinking (3 frames) |

The layers are positioned for the current poster designs. If you redesign a poster, remove its entry from `POSTERS` in `posterMotion.js` (the flat PNG then shows without animation) or export its layers again.

After changing a poster or a layer, bump the cache version in `service-worker.js` (see the main README).
