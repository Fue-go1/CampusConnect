/**
 * myEvents.js — Screen 06: My events
 * Two tabs: Going (RSVP'd) and Saved.
 *  - In-app reminder banner on events starting within 24 hours
 *    ("Starts in 2 hours at Room 203"); the app has no push notifications.
 *  - Each RSVP'd event has a check-in QR code holding the event id and this
 *    student's id. The organiser scans it at the door (simulated in the demo).
 *  - Works offline: everything here comes from data cached on the phone.
 *
 * On a PC (Figma D06) the tabs become a segmented control beside the title,
 * the next event starting soon gets a banner at the top, and each row shows
 * its check-in code on the right (open for events in the next 24 hours,
 * behind a button for later ones).
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvents, updateText } from '../data.js';
import { esc, eventStart, relativeTime, now, plural, isDesktop, formatWhen } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { eventCard, emptyState, eventMedia, eventBadges } from '../components/eventCard.js';
import { icons } from '../components/icons.js';
import { qrSvg } from '../components/qr.js';
import { toast } from '../components/toast.js';

let activeTab = 'going';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Text stored in a check-in QR code. */
export function checkinPayload(eventId, studentId) {
  return `CAMPUSCONNECT:CHECKIN:${eventId}:${studentId}`;
}

/** Reminder banner for events starting in the next 24 hours. */
function reminder(ev) {
  if (!ev.start) return '';
  const start = eventStart(ev);
  const diff = start - now();
  if (diff <= 0 || diff > DAY_MS) return '';
  return `<div class="notice notice--reminder card-extra">${icons.bell}<p><strong>Starts ${relativeTime(start)}</strong> at ${esc(ev.venue)}.</p></div>`;
}

function goingExtras(ev, studentId, checkins) {
  const parts = [reminder(ev)];
  if (ev.update) parts.push(`<div class="notice notice--update card-extra">${icons.alert}<p>${esc(updateText(ev))}</p></div>`);
  if (checkins[ev.id]) {
    parts.push(`<p class="checked-in card-extra">${icons.check}<span>Checked in. Stamp added to your <a href="#/passport">passport</a>.</span></p>`);
  } else if (!ev.isPast) {
    parts.push(`
      <details class="qr-box card-extra">
        <summary>${icons.qr}<span>Show check-in code</span></summary>
        <div class="qr-box__panel">
          ${qrSvg(checkinPayload(ev.id, studentId), `Check-in code for ${ev.title}`)}
          <p class="hint">Show this at the door. Student ID: <span class="mono">${esc(studentId)}</span></p>
        </div>
      </details>`);
  }
  return parts.join('');
}

/* ------------------------------------------------------------ PC layout */

const startsSoon = (ev) => ev.start && eventStart(ev) > now() && eventStart(ev) - now() <= DAY_MS;

/** Right-hand side of a "Going" row: check-in code or checked-in note. */
function deskCheckin(ev, studentId, checkins) {
  if (checkins[ev.id]) {
    return `<p class="checked-in">${icons.check}<span>Checked in. Stamp added to your <a href="#/passport">passport</a>.</span></p>`;
  }
  if (ev.isPast) return '';
  const code = qrSvg(checkinPayload(ev.id, studentId), `Check-in code for ${ev.title}`);
  const text = `<p class="mrow__code-label">Check-in code</p>
    <p class="mrow__code-text">Show this at the door to check in and collect your passport stamp. Student ID: <span class="mono">${esc(studentId)}</span></p>`;
  if (startsSoon(ev)) {
    return `<div class="mrow__code">${code}<div>${text}</div></div>`;
  }
  return `<details class="mrow__reveal">
      <summary class="btn btn--secondary">${icons.qr}Show check-in code</summary>
      <div class="mrow__code">${code}<div>${text}</div></div>
    </details>`;
}

function deskRow(ev, side) {
  return `
  <article class="card mrow${ev.isPast ? ' is-past' : ''}">
    ${eventMedia(ev, 'mrow__media')}
    <div class="mrow__body">
      <h3 class="mrow__title"><a class="stretched-link" href="#/event/${encodeURIComponent(ev.id)}">${esc(ev.title)}</a></h3>
      <p class="mrow__meta">${esc(formatWhen(ev))} · ${esc(ev.venue)}</p>
      <p class="mrow__club">${esc(ev.club?.name || '')}</p>
      ${eventBadges(ev)}
      ${ev.update ? `<div class="notice notice--update card-extra">${icons.alert}<p>${esc(updateText(ev))}</p></div>` : ''}
    </div>
    ${side ? `<div class="mrow__side card-extra">${side}</div>` : ''}
  </article>`;
}

export default {
  title: 'My events',
  roles: ['student'],

  render(main, { refresh }) {
    const profile = store.getProfile();
    const checkins = store.getCheckins();
    const all = getEvents();
    const byDate = (a, b) => eventStart(a) - eventStart(b);
    const going = all.filter((e) => e.isGoing).sort(byDate);
    const saved = all.filter((e) => e.isSaved).sort(byDate);
    const upcomingGoing = going.filter((e) => !e.isPast);
    const pastGoing = going.filter((e) => e.isPast);

    const desktop = isDesktop();
    const unsaveBtn = (ev) => `<button type="button" class="btn ${desktop ? 'btn--secondary' : 'btn--text btn--small'} card-extra" data-unsave="${esc(ev.id)}">${icons.close}Remove from saved<span class="sr-only">: ${esc(ev.title)}</span></button>`;
    const goingItem = (ev) => (desktop
      ? deskRow(ev, deskCheckin(ev, profile.studentId, checkins))
      : eventCard(ev, { headingLevel: 3, extra: goingExtras(ev, profile.studentId, checkins) }));
    const listClass = desktop ? 'mrows' : 'card-list';

    const goingPanel = going.length
      ? `<ul class="${listClass}" role="list">${upcomingGoing.map((ev) => `<li>${goingItem(ev)}</li>`).join('')}</ul>
         ${!upcomingGoing.length ? '<p class="hint">No upcoming events. Your past events are below.</p>' : ''}
         ${pastGoing.length ? `<h3 class="${desktop ? 'mlabel' : 'section-title section-title--small'}">Earlier</h3>
           <ul class="${listClass}" role="list">${pastGoing.map((ev) => `<li>${goingItem(ev)}</li>`).join('')}</ul>` : ''}`
      : emptyState({ title: 'No events yet', text: 'When you RSVP to an event it appears here with your check-in code.', actionLabel: 'Find events', actionHref: '#/discover' });

    const savedPanel = saved.length
      ? `<ul class="${listClass}" role="list">${saved.map((ev) => `<li>${desktop ? deskRow(ev, unsaveBtn(ev)) : eventCard(ev, { extra: unsaveBtn(ev) })}</li>`).join('')}</ul>`
      : emptyState({ title: 'Nothing saved', text: 'Tap the bookmark on any event to keep it here for later.', actionLabel: 'Find events', actionHref: '#/discover', icon: icons.bookmark });

    const tabList = `
      <div class="tabs${desktop ? ' tabs--seg' : ''}" role="tablist" aria-label="My events">
        <button type="button" role="tab" id="tab-going" aria-controls="panel-going" aria-selected="${activeTab === 'going'}" tabindex="${activeTab === 'going' ? 0 : -1}">
          Going <span class="count">${upcomingGoing.length}</span></button>
        <button type="button" role="tab" id="tab-saved" aria-controls="panel-saved" aria-selected="${activeTab === 'saved'}" tabindex="${activeTab === 'saved' ? 0 : -1}">
          Saved <span class="count">${saved.length}</span></button>
      </div>`;

    // PC: one banner at the top for the next event starting within 24 hours.
    const next = desktop && upcomingGoing.find(startsSoon);
    const banner = next ? `
      <a class="soon-banner" href="#/event/${encodeURIComponent(next.id)}">
        <span class="soon-banner__icon" aria-hidden="true">${icons.bell}</span>
        <span><strong>Starts ${esc(relativeTime(eventStart(next)))}</strong><span>${esc(next.title)} · ${esc(next.venue)}</span></span>
      </a>` : '';

    main.innerHTML = `
      ${desktop
        ? `<header class="dhead"><div class="dhead__text"><h1 class="screen-title" tabindex="-1">My events</h1></div>${tabList}</header>`
        : `${screenHeader({ title: 'My events' })}${tabList}`}
      <div role="tabpanel" id="panel-going" aria-labelledby="tab-going" ${activeTab === 'going' ? '' : 'hidden'}>
        ${banner}
        ${upcomingGoing.length ? `<p class="hint">${plural(upcomingGoing.length, 'event')} coming up.${navigator.onLine ? '' : ' Available offline.'}</p>` : ''}
        ${goingPanel}
      </div>
      <div role="tabpanel" id="panel-saved" aria-labelledby="tab-saved" ${activeTab === 'saved' ? '' : 'hidden'}>
        ${savedPanel}
      </div>`;

    // Tabs: click or left/right arrow keys (WAI-ARIA tabs pattern).
    const tabs = [...main.querySelectorAll('[role="tab"]')];
    const select = (tab) => {
      activeTab = tab.id === 'tab-going' ? 'going' : 'saved';
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        main.querySelector(`#${t.getAttribute('aria-controls')}`).hidden = !on;
      });
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        select(next);
        next.focus();
      });
    });

    main.querySelectorAll('[data-unsave]').forEach((btn) => btn.addEventListener('click', () => {
      const id = btn.dataset.unsave;
      store.toggleId(KEYS.saved, id, false);
      refresh();
      main.querySelector('#tab-saved')?.focus();
      toast('Removed from saved.', { type: 'info', action: 'Undo', onAction: () => { store.toggleId(KEYS.saved, id, true); refresh(); toast('Saved again.'); } });
    }));
  },
};
