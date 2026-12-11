/**
 * checkin.js — Executive check-in mode for one event.
 * Shows a QR code for the event (students could scan it to open the event
 * page) and lists check-ins. Real scanning needs a camera library, which is
 * out of scope, so the demo uses "Simulate check-in": it marks the student
 * on this device as attended and awards a passport stamp. The student tab
 * sees the stamp immediately through the storage event.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvent } from '../data.js';
import { esc, formatWhen, appLink } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { emptyState } from '../components/eventCard.js';
import { icons } from '../components/icons.js';
import { qrSvg } from '../components/qr.js';
import { toast } from '../components/toast.js';

export default {
  title: 'Check-in',
  roles: ['exec'],

  render(main, { param, refresh }) {
    const ev = getEvent(param);
    if (!ev) {
      main.innerHTML = `${screenHeader({ title: 'Check-in', back: '#/dashboard' })}
        ${emptyState({ title: 'Event not found', actionLabel: 'Back to dashboard', actionHref: '#/dashboard' })}`;
      return;
    }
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
