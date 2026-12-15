/**
 * checkin.js — Executive check-in mode for one event.
 *
 * With Firebase: the executive scans each student's check-in code (My events)
 * with their phone's camera, which opens #/scan (scan.js). This screen lists
 * everyone who RSVP'd, live, with a Check in button for each as a backup
 * (a code that will not scan, a phone with a flat battery). Each check-in is
 * saved in Firestore and reaches the student's own phone as a passport stamp.
 *
 * Without Firebase (local mode, or ?demo): "Simulate check-in" marks the
 * student using this browser as attended. Another tab of the same browser
 * sees the stamp immediately through the storage event.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvent, isRemoteActive } from '../data.js';
import { esc, formatWhen, appLink } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { emptyState } from '../components/eventCard.js';
import { icons } from '../components/icons.js';
import { qrSvg } from '../components/qr.js';
import { toast } from '../components/toast.js';

export default {
  title: 'Check-in',
  roles: ['exec'],
  // The live list updates itself, so it is not redrawn on every database change.
  get keepOnSync() { return isLive(); },

  render(main, { param, refresh }) {
    const ev = getEvent(param);
    if (!ev) {
      main.innerHTML = `${screenHeader({ title: 'Check-in', back: '#/dashboard' })}
        ${emptyState({ title: 'Event not found', actionLabel: 'Back to dashboard', actionHref: '#/dashboard' })}`;
      return undefined;
    }
    if (isLive()) return renderLive(main, ev);
    const profile = store.getProfile();
    const checkedInAt = store.getCheckins()[ev.id];

    main.innerHTML = `
      ${screenHeader({ title: 'Check-in', eyebrow: ev.title, back: '#/dashboard' })}
      <div class="stack">
        <p class="meta">${icons.clock}<span>${esc(formatWhen(ev))} · ${esc(ev.venue)}</span></p>
        <div class="qr-panel">
          ${qrSvg(appLink(`#/event/${ev.id}`), `QR code for ${ev.title}. Students scan it to open the event.`)}
          <p class="hint">Show this at the door. Students scan it to open the event, then show you their own check-in code from My events.</p>
        </div>

        <section class="section" aria-labelledby="checked-title">
          <h2 class="section-title" id="checked-title">Checked in</h2>
          <p class="big-line"><strong>${checkedInAt ? 1 : 0}</strong> of ${ev.going} going</p>
          ${checkedInAt
            ? `<ul class="link-list"><li>${icons.check}<span>Student <span class="mono">${esc(profile.studentId)}</span> at ${new Date(checkedInAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></li></ul>`
            : '<p class="hint">Nobody has checked in yet.</p>'}
        </section>
      </div>

      <div class="sticky-cta">
        <p class="sticky-cta__note">Demo: checks in the student using this browser and gives them a passport stamp.</p>
        ${checkedInAt
          ? `<button type="button" class="btn btn--going btn--block btn--lg" id="undo-checkin">${icons.check} Checked in <span class="btn__sub">Tap to undo</span></button>`
          : `<button type="button" class="btn btn--primary btn--block btn--lg" id="simulate">${icons.qr}Simulate check-in</button>`}
      </div>`;

    main.querySelector('#simulate')?.addEventListener('click', () => {
      store.toggleId(KEYS.rsvps, ev.id, true); // attending implies going
      store.checkIn(ev.id);
      refresh();
      main.querySelector('#undo-checkin')?.focus();
      toast(`Student ${profile.studentId} checked in. Passport stamp awarded.`);
    });

    main.querySelector('#undo-checkin')?.addEventListener('click', () => {
      store.update(KEYS.checkins, {}, (all) => { const next = { ...all }; delete next[ev.id]; return next; });
      refresh();
      main.querySelector('#simulate')?.focus();
      toast('Check-in removed.', { type: 'info' });
    });
  },
};

const isLive = () => isRemoteActive() && !store.isDemoMode();
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Firebase: live list of RSVPs with their check-ins. Returns a cleanup function. */
function renderLive(main, ev) {
  main.innerHTML = `
    ${screenHeader({ title: 'Check-in', eyebrow: ev.title, back: '#/dashboard' })}
    <div class="stack">
      <p class="meta">${icons.clock}<span>${esc(formatWhen(ev))} · ${esc(ev.venue)}</span></p>
      <div class="notice notice--info">${icons.qr}<p>Scan each student's check-in code (in their My events) with your phone's camera, then tap <strong>Check in</strong>. Their passport stamp appears on their phone. Sign in on this phone first.</p></div>
      <section class="section" aria-labelledby="checked-title">
        <h2 class="section-title" id="checked-title">Checked in</h2>
        <div id="attendance" aria-live="polite"><p class="loading" role="status">Loading the guest list…</p></div>
      </section>
      <details class="preview-detail">
        <summary>Event code for the door</summary>
        <div class="qr-panel">
          ${qrSvg(appLink(`#/event/${ev.id}`), `QR code for ${ev.title}. Scanning it opens the event.`)}
          <p class="hint">Scanning this opens the event page, so someone who has not RSVP'd yet can do it at the door.</p>
        </div>
      </details>
    </div>`;
  const box = main.querySelector('#attendance');
  let off = () => {};
  let fb = null;

  const draw = ({ rsvps, checkins }) => {
    const done = rsvps.filter((r) => checkins[r.uid]);
    // Waiting first, so the next student to check in is near the top.
    const list = [...rsvps].sort((a, b) => Boolean(checkins[a.uid]) - Boolean(checkins[b.uid])
      || String(a.studentId).localeCompare(String(b.studentId)));
    box.innerHTML = `<p class="big-line"><strong>${done.length}</strong> of ${rsvps.length} going</p>
      ${list.length ? `<ul class="guest-list" role="list">${list.map((r) => {
        const at = checkins[r.uid];
        const id = esc(r.studentId || 'Student');
        return `<li class="guest">
          <span class="guest__id mono">${id}</span>
          ${at
            ? `<span class="guest__done">${icons.check}${esc(timeOf(at))}</span>
               <button type="button" class="btn btn--text btn--small" data-undo="${esc(r.uid)}">Undo<span class="sr-only"> check-in for ${id}</span></button>`
            : `<button type="button" class="btn btn--primary btn--small" data-in="${esc(r.uid)}">Check in<span class="sr-only"> ${id}</span></button>`}
        </li>`;
      }).join('')}</ul>` : '<p class="hint">Nobody has RSVP\'d yet.</p>'}`;
    box.querySelectorAll('[data-in], [data-undo]').forEach((btn) => btn.addEventListener('click', async () => {
      const uid = btn.dataset.in || btn.dataset.undo;
      const on = Boolean(btn.dataset.in);
      const student = rsvps.find((r) => r.uid === uid);
      btn.disabled = true;
      try {
        await fb.setCheckin(ev.id, uid, student?.studentId, on);
        toast(on ? `Student ${student?.studentId || ''} checked in.` : 'Check-in removed.', on ? {} : { type: 'info' });
      } catch (err) {
        console.warn(err);
        btn.disabled = false;
        toast('Could not save the check-in. Check your connection and try again.', { type: 'error' });
      }
    }));
  };

  let left = false;
  import('../firebase.js').then((mod) => {
    if (left) return;
    fb = mod;
    off = fb.watchAttendance(ev.id, draw, (err) => {
      console.warn(err);
      box.innerHTML = '<p class="notice notice--error">Could not load the guest list. Check that you are signed in for this club, then try again.</p>';
    });
  });
  return () => { left = true; off(); };
}

