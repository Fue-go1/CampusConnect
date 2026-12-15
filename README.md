# CampusConnect

A club and event discovery app for Academic City University students, built as a prototype for **CS4134/IT4140 Human Computer Interaction**.

Students, especially first-years, miss clubs and events because information is scattered across WhatsApp groups, Instagram and posters, arrives late, and does not show whether they are free. CampusConnect shows a short list of events that match a student's interests **and** fit around their class timetable. Club executives post events, see who is coming, send updates and check students in.

The app works alongside WhatsApp and Instagram, not instead of them: organisers share event links to those channels, and the app holds the official details.

It is a **Progressive Web App** written in plain HTML, CSS and JavaScript (ES modules). There is no framework and no build step. Clubs, events, RSVPs and follows are stored in **Cloud Firestore**, so they update live on every device, and club executives sign in with **Firebase Authentication**.

**Live app:** <https://fue-go1.github.io/CampusConnect/>

---

## 1. Run it locally

`fetch()` and service workers do not work when you open `index.html` straight from a folder (`file://`). Run a small local server from the project folder instead. Any one of these works:

| Option | How |
| --- | --- |
| VS Code Live Server | Install the *Live Server* extension, right-click `index.html`, choose **Open with Live Server**. This project uses **http://127.0.0.1:5511** (set in `.vscode/settings.json`, not the default 5500) so it does not clash with another PWA installed on that origin. |
| Python | `python -m http.server 8000`, then open <http://localhost:8000> |
| Node | `npx serve .`, then open the address it prints |

Service workers only run on `localhost` or HTTPS, so use `localhost` (not your computer's IP address) when testing offline mode.

There is nothing to install and nothing to build: the files in this folder are the app.

**The local copy uses the live database.** An RSVP or an event published from `localhost` also appears on the deployed site. To work without Firebase, empty the values in `js/firebase-config.js`: the app then loads `sample-data.json` and keeps every change in the browser. Do not commit that change.

**Seeing an old version?** The service worker serves the app from its offline copy, so:

- Check the address. Only **http://127.0.0.1:5511** gets the newest files. A tab or installed app on another port (5500, 5510) keeps showing whatever it saved last, even with no server running.
- Bump `CACHE` in `service-worker.js` after every change (see below). The next reload then installs the new version and the page reloads itself onto it.
- Still stuck: DevTools (F12) > **Application** > **Service workers** > **Unregister**, then **Storage** > **Clear site data**, and reload. Tick **Update on reload** there while developing.
- The PC layout starts at 1024px. To see the phone screens on a computer, open DevTools and press Ctrl+Shift+M (device mode).

### Run it on your phone

On the same Wi-Fi as your computer:

```bash
node tools/phone.mjs
```

It serves the app to your network (Live Server here only listens on `127.0.0.1`, which a phone cannot reach) and prints a QR code in the terminal. Scan it with the phone's camera. If the phone cannot connect, allow Node.js through Windows Firewall for private networks. Over plain `http` on a network address the phone's browser does not run the service worker, so offline mode and Install are off there; the deployed HTTPS site has everything.

On the deployed site, the PC layout's **Profile** screen shows an **Open on your phone** QR code for the site's own address.

### Run the logic tests

```bash
node tools/test-logic.mjs
```

This checks the timetable clash check, the recommendations, the calendar (.ics) file, the create-event validation and the poster rules (44 checks, no test framework needed).

---

## 2. Deploy

### Hosting

The live app is on GitHub Pages: a push to `main` updates it. The app is static files, so any static host works. Installing a PWA needs HTTPS, which all of these provide.

- **Netlify:** drag the project folder onto <https://app.netlify.com/drop>, or connect the GitHub repository with no build command and publish directory `.`.
- **Vercel:** import the repository, framework preset **Other**, no build command, output directory `.`.
- **GitHub Pages:** repository **Settings > Pages**, source **Deploy from a branch**, branch `main`, folder `/ (root)`. All paths in the app are relative, so it works under `https://<user>.github.io/CampusConnect/`.

### Firebase (already set up for the live app)

To connect the app to another Firebase project:

1. In the [Firebase console](https://console.firebase.google.com), create a project, a Firestore database and a web app. Copy the web app's config into `js/firebase-config.js`. These values are public by design: the security rules protect the data, not the config.
2. Under **Authentication > Sign-in method**, turn on **Anonymous** (students) and **Email/Password** (executives).
3. Under **Firestore > Rules**, paste the contents of `firestore.rules` and publish. Repeat this after every change to that file: pushing to GitHub does not update the rules.
4. Add an executive: create the user under **Authentication > Users**, copy the User UID, then in Firestore add a document `clubExecs/{User UID}` with a field `clubs`, an array of club ids such as `writers` and `tech`. Never put passwords in this repository.
5. Open `tools/seed-firestore.html` on the local server, sign in as the executive and load the sample clubs and events. It does nothing if the database already has data.

### After every change: bump the cache version

The service worker serves the app from its cache first, so **users keep seeing the old version until the cache name changes**. After editing any file, open `service-worker.js` and change:

```js
const CACHE = 'campusconnect-v30';   // -> 'campusconnect-v31', 'campusconnect-v32', ...
```

The next visit installs the new version, deletes the old cache and shows a "new version is ready, Reload" message. If you add or rename a file, also add it to the `APP_SHELL` list in the same file.

During development you can avoid caching altogether: in Chrome DevTools, open **Application > Service workers** and tick **Update on reload** (or **Bypass for network**).

---

## 3. Running the demo

Use **two devices**, for example a phone as the student and a laptop as the organiser. On one computer, use a normal window and a private window: two tabs of the same window share one sign-in.

1. **Student (phone):** open the live app. Pick interests and tap some class hours, then **Show my events**. "For you" shows events with reason labels. No account is needed.
2. Open an event, tap **RSVP**, then **Add to calendar**. The number going also changes on the laptop, without reloading.
3. **Organiser (laptop):** open **Profile**, sign in under *Club executive sign-in*, and choose the club under **Posting for** if the account has more than one. On **Dashboard**, open **Edit / Send update** for an event, change the venue and save. The student sees an "Updated: venue changed to ..." notice.
4. On the laptop, open **Create**, fill in the form (watch the live preview), add a poster picture and an animation, and **Publish**. If the date is within 7 days, a category matches the student's interests and it does not clash with a class, the event can appear in their "For you" list.
5. **Check-in:** on the student's phone, open **My events**: an event starting within 24 hours shows its check-in code. On the organiser's phone (signed in), scan the code with the camera app and tap **Check in**. The student's phone shows "Checked in. New passport stamp!" and the stamp appears in **Passport**. With only one phone, use **Dashboard > Check-in** on the laptop instead: it lists everyone who RSVP'd, with a **Check in** button for each.

**Tips for the demo**

- Add `?now=2026-12-15T14:30` to the address, before any `#`, to pretend it is another date and time. This keeps the sample events "upcoming" after their dates have passed, and is useful to rehearse the "starts in 2 hours" reminders.
- Add `?demo` to bring back the Student / Club executive switch without a sign-in, for looking at the organiser screens only. The security rules still refuse to publish events for someone who is not signed in as an executive. **Profile > Reset demo data** is shown in this mode, and clears what is stored on the device.

---

## 4. Features

### Student

| Screen | Route | What it does |
| --- | --- | --- |
| Interest set-up | `#/setup` | First launch only (editable later from Profile). Interest chips, and a Monday to Friday timetable (8 AM to 6 PM) where class hours are tapped as busy, or marked several at once by dragging the mouse across the grid (starting on a class clears instead, Escape cancels). On touch screens there is no dragging: a finger on the grid scrolls the page, and each tap marks one hour. "Skip for now" shows popular events instead. |
| Discover | `#/discover` | A greeting, search box and one row of filter chips (For you, Today, This week, categories); **For you** cards (events in the next 7 days that match interests or followed clubs and do not clash with classes, each with a reason label, plus one *Try something new*), each showing its whole poster, the host club and how many are going; then **More this week** and **Later** as rows with a date badge. |
| Event detail | `#/event/:id` | Date, time, venue with Directions (Google Maps), cost, what to bring, description, number going. Large RSVP button at the bottom. Save, Share (Web Share API, falling back to copy), Add to calendar (.ics with a 1-hour reminder, or Google Calendar). Shows organiser updates. |
| Club directory | `#/clubs` | All clubs with search and a category filter. |
| Club profile | `#/club/:id` | Description, meeting times, how to join, upcoming events, **Follow** (followed clubs' events get "From a club you follow" and a boost). |
| My events | `#/my-events` | Tabs for **Going** and **Saved**. In-app reminder for events starting within 24 hours. A check-in **QR code** for each RSVP'd event: a link that an executive scans at the door. The stamp arrives on the student's phone a moment later. |
| Campus passport | `#/passport` | Events attended, categories tried and stamps still to unlock; a pixel-art stamp for each event checked in to, a locked tile for each category not tried yet, a "Next: try a … event" nudge, and an attendance record. |
| Profile | `#/profile` | Interests and timetable, followed clubs, install app, and the club executive sign-in. Signed-in executives can switch between the Student and Club executive views and choose the club they post for. |

### Club executive (needs a sign-in)

There is no sign-up screen. An administrator creates each executive's account and links it to one or more clubs, so only approved people can post for a club.

| Screen | Route | What it does |
| --- | --- | --- |
| Dashboard | `#/dashboard` | The club's events with RSVP counts against capacity, and **Edit / Send update**, **Check-in** and **View** for each. |
| Create event | `#/create` | Form with **live preview** of the card and full page, an optional **poster picture** with a choice of animation, inline validation, **Save draft** (kept on this device and restored next time), then a success screen with **Share to WhatsApp** and **Copy link**. |
| Edit / Send update | `#/edit/:id` | Same form, pre-filled. The picture and its animation can be changed or removed. Changing the date, time or venue marks the event as updated for students, with an optional message. |
| Check-in | `#/checkin/:id` | Live list of everyone who RSVP'd, with the time each was checked in and a **Check in** or **Undo** button for each (for a code that will not scan), plus the event's own QR code. Without Firebase it has **Simulate check-in** instead. |
| Scanned check-in code | `#/scan/:event/:student` | Opens when an executive scans a student's code with the phone's camera: the student ID and one large **Check in** button. Someone who is not an executive of that club is told what the code is for, and can sign in from there. |

### Where the data is kept

| In Firestore (shared between devices) | Only in the browser (localStorage) |
| --- | --- |
| Clubs, events and the number going | Interests and class timetable (kept private on purpose) |
| RSVPs and followed clubs, under an anonymous ID | Saved events and event drafts |
| Uploaded poster pictures | Passport stamps (a copy of the student's own check-ins) |
| Check-ins at the door |  |

Students do not create an account: each browser gets an anonymous Firebase ID. The rules in `firestore.rules` decide who can change what:

- Executives can create and edit events only for their own clubs.
- A student can add or remove only their own RSVP, the count can change only together with that RSVP, and it cannot pass the event's capacity.
- Follows can be read only by their owner.
- Only an executive of the event's club can check a student in, only if that student RSVP'd, and the time is set by the server. A student can read only their own check-in.
- Everything not listed in the rules is refused.

### How the recommendations work (`js/recommend.js`)

1. Take events that have not ended and start within the next 7 days.
2. Remove events that **clash** with a busy timetable slot. Two time ranges overlap when each starts before the other ends. Weekend events and events whose time is not confirmed are never treated as clashes. The feed says how many events were hidden.
3. Keep events that match an interest or come from a followed club, and score them: +3 followed club, +2 per matching interest, +3 if published in the last 2 days, and up to +1 for how full the event is.
4. Show the top 5 in date order, each with the strongest reason: "From a club you follow", "Popular: 41 going" (30 or more RSVPs, using the real count) or "Because you picked Tech".
5. Add one **Try something new** event from a category the student did not pick.

If the student skipped set-up, the five most popular events this week are shown instead.

*Design change:* an earlier version labelled some events "N friends are going" and gave them a small boost. The app has no friends feature, so the number was invented. On a public app with real students that would be false social proof, a dark pattern, so it was replaced with the real RSVP count. A friends feature needs student accounts (see Future work).

### HCI principles in the design

| Principle | Where |
| --- | --- |
| Visibility of system status, gulf of evaluation | A toast confirms every action (RSVP, save, follow, publish, check-in, update). Buttons change state ("Going ✓", "Following"). Live preview while creating an event. Offline banner. |
| Fitts's law | Bottom navigation and the main action (RSVP, Follow, Publish, Check in) are large and in the lower, thumb-reach part of the screen. Touch targets are at least 44 px; primary buttons are 48 to 56 px. Whole event cards are tappable. |
| Hick's law | "This week for you" is capped at 6 events. Discover has only three filters. Executives see 3 menu items. First-launch set-up hides the menu so there is one task. |
| Consistency | One event card component everywhere; one button style per role (primary, secondary, text); the same wording ("RSVP", "Going", "Saved", "Updated"). |
| Error prevention and recovery | Inline validation on create/edit (required fields, end after start, no past dates, start not already passed, at most 2 categories, capacity not below RSVPs). Undo in the toast after un-RSVP, unsave, unfollow and clearing the timetable. A confirm step before resetting data. Friendly empty states and a retry screen if data fails to load. |
| Accessibility (WCAG 2.1 AA) | Text contrast at least 4.5:1; visible focus rings; semantic HTML (headings, lists, tables, fieldsets, `dl`); labels on all inputs; alt text on posters and stamps; state never shown by colour alone (ticks, "Class" text, badges with words, nav indicator bar); `prefers-reduced-motion` turns off transitions and starts the poster animations paused; everything that moves by itself can be paused (2.2.2 Pause, Stop, Hide), by mouse, touch or keyboard; sizes in `rem` so text can be enlarged; skip link; focus moves to each new screen's heading; toasts announced via `aria-live`; arrow-key navigation in the timetable grid and the My events tabs (mouse drag-to-select in the timetable is a shortcut; tapping or the keyboard still sets each hour). |
| User control and freedom (animated posters) | Posters only move on the event page the student chose to open, never in the feed. One click on the poster pauses it and the page background. Nothing moves while the tab is hidden. |
| Consistency with other products (Jakob's law) | Animated posters are paused and played like a video: point at the poster, then click anywhere on it. |
| Signifiers and feedback | Pointing at an event card darkens its poster, which shows that the card can be clicked. Pointing at an animated poster shows its Pause or Play icon. A soft fade at the top and bottom of the screen shows that there is more to scroll to. |
| Recognition rather than recall | Reason labels explain each recommendation; the hidden-by-clash count explains what is missing. |

### PWA

- `manifest.json` (standalone, icons at 192 and 512 px plus a maskable icon).
- `service-worker.js`: versioned cache; pre-caches the app shell on install; cache-first for the app shell; network-first with cache fallback for `sample-data.json`; posters cached when first loaded. The Firebase SDK files are cached too.
- Firestore keeps its own offline copy of the data, so the app opens offline after a first visit.
- Offline banner. Saved events, My events and check-in QR codes work offline.
- **Install app** button on Profile (Android, desktop Chrome and Edge), and a dismissible "Install: tap Share, then Add to Home Screen" banner on iPhone Safari.

### Animated posters

The three featured posters (and the Hackathon and Carols posters) are animated in the group's Figma file, and the app plays the same animations with the Web Animations API. The durations, keyframe times and easing curves are copied from Figma:

- **Open Mic Night** (2 s loop): the microphone tilts back 10° and three sound arcs fade in one after another.
- **Praise Thee** (7 s loop): "A saviour has been born" is written in one letter at a time, each fading in from a soft blur, while "Luke 2:11" fades in below. The lettering is live text in Grenze Gotisch (bundled in `fonts/`, SIL Open Font License). A paused poster shows the finished lettering.
- **Pixel Art Jam** (0.55 s and 3.3 s loops): the cybernetic arm fires; the mage raises the staff, runes float up and fade, and the mage blinks.

Where they move: only on the event page. Cards in the Discover feed show the whole poster (its own 800 x 1030 shape, nothing cut off) as a still image, and list thumbnails stay still too; opening the event plays its poster. This keeps the feed calm for comparing events, and motion only appears after the student chooses an event.

How the animations work: the flat PNG stays underneath, so the poster still shows if the script or the layers fail. On top sits an 800 x 1030 layer, scaled to fit, that covers the moving parts with their background and draws them again from the files in `posters/anim/`. Frame 0 matches the flat poster pixel for pixel.

Keeping the user in control:

- The poster starts playing when the page opens, and the whole poster is its Pause / Play button, as in a video player. Pointing at it darkens the poster and shows the Pause or Play icon in the centre. The icon and the darkening fade out when the mouse rests for about 1.5 seconds, or soon after a click, and come back when the mouse moves.
- Touch screens have no hover, so a small icon stays in the corner: Pause while the poster plays, Play while it is paused. Tapping anywhere on the poster switches.
- Keyboard: Tab to the poster, then Space or Enter. This meets WCAG 2.2.2 (Pause, Stop, Hide).
- The same button pauses the moving page background. On still posters it is a small button in the corner, because a large Play button would suggest that the poster itself moves.
- With reduced motion set on the device, everything starts paused until the user presses Play.
- A poster only moves while it is on screen and the tab is visible, which saves battery and avoids motion the user is not looking at.

*Design change:* an earlier version showed the featured events in an auto-advancing carousel. It was removed, because a carousel shows one event at a time and the motion served looks more than the user's task, which is comparing events against free time. The row shows all three posters at once.

### Posters uploaded by executives

- The Create and Edit screens accept a JPG, PNG or WebP picture. GIFs and videos are refused with an explanation, because a browser cannot pause a GIF.
- `js/components/posterUpload.js` redraws the picture at 800 x 1030 px and under 400 KB, which also removes hidden data such as the photo's location. A picture of another shape is shown whole on a blurred background, so text is not cropped.
- The executive can add an animation, **Drifting lights** or **Code rain**. It plays on the event page only, with the same controls as the other posters.
- Pictures are stored in Firestore, so Firebase's separate file storage is not needed.

### Event page background and scroll fade

- The event's poster, enlarged and blurred under a light wash, fills the background of its page and moves (`js/components/backdropMotion.js`). With a mouse it is a parallax effect: the background glides away from the pointer and tilts slightly, as if it sat behind the page. On touch screens it drifts by itself in a 20-second loop. The poster's Pause / Play control stops it in both cases, and it starts still when the device asks for reduced motion. Text on it uses slightly darker colours, with a soft light area behind the text column, to keep at least 4.5:1 contrast.
- Content fades softly over 40 px at the top and bottom of the screen while scrolling (`js/components/scrollFade.js`).

### PC layout (Figma page "Desktop (PC)", frames D01 to D08)

From 1024px wide the app switches to the PC design. The phone layout is unchanged below that width, and the switch happens live when the window is resized.

- A 248px **sidebar** replaces the bottom bar: logo, the same destinations, and a mode card at the bottom that switches between Student and Club executive (executives sign in first). The sidebar icons are the SVGs exported from Figma (`icons/nav/`).
- **D01 Set-up:** the form sits in a centred white card with the logo, "Step 1 of 1", a wide timetable (busy hours filled dark with the word "Class") and the two buttons at the bottom right. No sidebar on first launch.
- **D02 Discover:** greeting and a search box in the header; one row of filter chips (For you, Today, This week, then categories); a three-column grid of large cards for "For you"; two columns of date rows for "More this week" and "Later".
- **D03 Event detail:** poster on the left; host and Follow, title, tags, three fact rows (when, where, cost and what to bring), number going, About, and the Save / Add to calendar / RSVP buttons inline.
- **D04 Clubs:** chips and a three-column grid of club tiles, each with its own Follow button.
- **D05 Club profile:** banner (the club's poster, or its category colour), avatar, name and Follow; About on the left and upcoming events on the right.
- **D06 My events:** Going / Saved as a segmented control; a banner for the next event starting within 24 hours; each row shows its check-in QR code on the right (open for today's events, behind a button for later ones).
- **D07 Passport:** the same screen as on the phone, with larger numbers and tiles.
- **D08 Create:** Save draft and Publish in the header, the form in a white card, and the live preview in the right-hand column.

Shared code: `js/actions.js` (RSVP, Save, Follow with the same toasts and Undo on every screen) and the PC cards in `js/components/eventCard.js` (`featureCard`, `dateRow`, `linkRow`). The PC styles are in one block at the end of `css/styles.css` (`@media (min-width: 1024px)`), which also applies the Figma desktop tokens (border `#E5E1DC`, muted `#6B6575`, accent tint `#FCE8EF`).

---

## 5. Folder structure

```
index.html            the single page; loads css/styles.css and js/app.js
manifest.json         PWA manifest
service-worker.js     offline cache (bump CACHE after every change)
sample-data.json      clubs and events (placeholder data), used to fill the database and in local mode
firestore.rules       who can read and change what in the database
firebase.json, firestore.indexes.json   Firebase project files
css/
  styles.css          all styles; design tokens (colours, fonts, spacing) at the top
js/
  app.js              router, startup, live updates and two-tab sync, phone/PC switch
  actions.js          RSVP, Save and Follow with toasts and Undo (used by several screens)
  pwa.js              service worker registration, install prompt, iOS hint, offline banner
  store.js            localStorage/sessionStorage helpers (wrapped in try/catch)
  firebase-config.js  the public Firebase web config
  firebase.js         sign-in, RSVPs, follows, events and posters in Firestore
  data.js             loads clubs and events (Firestore or sample-data.json) and listens for changes
  recommend.js        "This week for you": clash check, scoring, reason labels
  calendar.js         .ics file (with reminder) and Google Calendar link
  utils.js            dates, times, escaping, category colours
  components/         eventCard.js, layout.js (header, bottom nav, PC sidebar), toast.js, qr.js, icons.js,
                      posterMotion.js (animated posters and their Pause / Play button),
                      posterUpload.js (prepares uploaded pictures), backdropMotion.js (moving
                      event page background), scrollFade.js (fade at the screen edges)
  screens/            one module per screen (setup, discover, event, clubs, club,
                      myEvents, passport, profile, create, dashboard, checkin, scan)
fonts/                Inter, Fraunces, Space Mono (woff2, stored locally for offline use)
icons/                app icons (pixel art); icons/nav/ holds the sidebar icons from Figma
stamps/               passport stamps, one per category (music, tech, arts and faith from Figma)
posters/              the 15 event posters, exported from Figma
  anim/               the moving layers of each poster (mic, sprites, Praise Thee background patch), also from Figma
vendor/qrcode.mjs     QR code generator, stored locally so it works offline
tools/
  make_pixel_assets.py  regenerates the app icons and the four non-Figma stamps (pure Python)
  test-logic.mjs        logic tests (node tools/test-logic.mjs)
  seed-firestore.html   loads the sample data into an empty Firestore database (needs an executive sign-in)
  phone.mjs             serve the app over Wi-Fi with a QR code for a phone (node tools/phone.mjs)
```

### Replacing placeholder art

- **Posters:** all 15 posters are exported from Figma (the three featured ones and the twelve regular events). Hackathon Kick-off and Christmas Carols and Karaoke are exported without their moving layer ("Matrix rain", "Firefly lights"), which the app draws. To change one, export again into `posters/` with the names in `posters/README.md`. If you change a poster's design, also remove its entry from `POSTERS` in `js/components/posterMotion.js` (or re-export its layers): the animation layers are drawn for the current design.
- **Stamps:** `music.png`, `tech.png`, `arts.png` and `faith.png` are the pixel stamps from the Figma file. `career.png`, `sports.png`, `entrepreneurship.png` and `academic-talks.png` are drawn in the same 56 x 56 style by `tools/make_pixel_assets.py`; replace them with your own art when the group has it, keeping the names. The app shows them at 56 x 56 with `image-rendering: pixelated`.
- **App icon:** replace the files in `icons/` (keep the sizes), or edit the pixel grid in `tools/make_pixel_assets.py` and run `python tools/make_pixel_assets.py`.

Bump the service worker cache version afterwards.

---

## 6. Known limitations

- **A student is one browser.** Students have no account, so their RSVPs do not follow them to another device, and clearing the browser's data loses access to them.
- **Check-in uses the phone's own camera app.** The executive must already be signed in on that phone's browser. If the camera app opens the link in a different browser, they sign in there once.
- **A student must RSVP before they can be checked in,** because a check-in is linked to their RSVP. Walk-ins can RSVP at the door first.
- **Executive accounts are created by hand** in the Firebase console. There is no sign-up or password reset screen.
- **Events cannot be deleted in the app,** only in the Firebase console.
- **The free Firebase plan has daily limits** on reads and writes.
- **Reminders are in-app only** (no push notifications). Adding the event to a calendar gives a real phone reminder through the .ics file.
- **Clubs and most events are placeholder data**, apart from the three featured events.
- If localStorage is blocked (some private browsing modes), choices kept in the browser are held in memory and lost on reload.
- Event times are treated as Ghana time (UTC+0) when building calendar files.

## 7. Future work (out of scope for this prototype)

- Student accounts with the university email, so RSVPs and stamps follow a student to any device, and students can add friends and see which friends are going.
- Deleting or cancelling events in the app, and a screen for managing executive accounts.
- Real push notifications for reminders and event updates.
- A scanner inside the app, so an executive can check in a queue of students without switching between the camera and the browser.
- Reading the student's timetable or Google Calendar automatically instead of tapping it in.
- Ticketing and payments for paid events.
- Chat, comments or social feeds (deliberately left out: WhatsApp and Instagram already do this).
- Dark mode, and translations.

---

## Credits and licences

- Posters and pixel art: designed by the group in Figma, including the Pixel Art Jam sprites and their animation frames.
- Fonts: [Inter](https://rsms.me/inter/), [Fraunces](https://github.com/undercasetype/Fraunces) and [Space Mono](https://github.com/googlefonts/spacemono), all under the SIL Open Font License (see `fonts/LICENSE-*.txt`).
- QR codes: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase, MIT licence. "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
