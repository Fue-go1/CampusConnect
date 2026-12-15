/**
 * dashboard.js — Executive dashboard
 * The club's events with RSVP counts against capacity, so executives can
 * predict attendance. Each event has three actions:
 *   Edit / Send update  -> #/edit/:id   (time or venue changes notify students)
 *   Check-in            -> #/checkin/:id (guest list; "Simulate check-in" without Firebase)
 *   View                -> #/event/:id  (see it as students do)
 * Counts update live when the student tab RSVPs (two-tab sync).
 */
import * as store from '../store.js';
import { getClub, getClubEvents, isRemoteActive } from '../data.js';
import { esc, formatWhen, eventStart, plural } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { emptyState } from '../components/eventCard.js';
import { icons } from '../components/icons.js';

function row(ev, checkedIn) {
  const pct = ev.capacity ? Math.min(100, Math.round((ev.going / ev.capacity) * 100)) : 0;
  return `
  <article class="card dash-card${ev.isPast ? ' is-past' : ''}">
    <div class="dash-card__head">
      <h3 class="dash-card__title">${esc(ev.title)}</h3>
      <div class="badges">
        ${ev.update ? `<span class="badge badge--updated">${icons.alert}Updated</span>` : ''}
        ${ev.isPast ? '<span class="badge">Ended</span>' : ''}
        ${ev.createdAt ? '<span class="badge">New</span>' : ''}
      </div>
    </div>
    <p class="meta">${icons.clock}<span>${esc(formatWhen(ev))}</span></p>
    <p class="meta">${icons.pin}<span>${esc(ev.venue)}</span></p>
    <div class="dash-card__stats">
      <p><strong>${ev.going}</strong> going${ev.capacity ? ` of ${ev.capacity}` : ''}${ev.isFull ? ' · full' : ''}</p>
      ${ev.capacity ? `<span class="meter" role="img" aria-label="${pct}% full"><span style="width:${pct}%"></span></span>` : ''}
      ${isRemoteActive() ? '' : `<p class="hint">${checkedIn ? `${icons.check}<span>1 checked in on this device</span>` : '<span>No check-ins yet</span>'}</p>`}
    </div>
    <div class="dash-card__actions">
      <a class="btn btn--secondary btn--small" href="#/edit/${esc(ev.id)}">${icons.edit}Edit / Send update<span class="sr-only"> for ${esc(ev.title)}</span></a>
      <a class="btn btn--secondary btn--small" href="#/checkin/${esc(ev.id)}">${icons.qr}Check-in<span class="sr-only"> for ${esc(ev.title)}</span></a>
      <a class="btn btn--text btn--small" href="#/event/${esc(ev.id)}">View<span class="sr-only"> ${esc(ev.title)}</span></a>
    </div>
  </article>`;
}

export default {
  title: 'Dashboard',
  roles: ['exec'],

  render(main) {
    const clubId = store.getExecClubId();
    const club = getClub(clubId);
    const checkins = store.getCheckins();
    const events = getClubEvents(clubId).sort((a, b) => eventStart(a) - eventStart(b));
    const upcoming = events.filter((e) => !e.isPast);
    const past = events.filter((e) => e.isPast);
    const totalGoing = upcoming.reduce((n, e) => n + e.going, 0);

    main.innerHTML = `
      ${screenHeader({ title: 'Dashboard', eyebrow: club ? club.name : '' })}
      <ul class="stats" role="list">
        <li><span class="big-number">${upcoming.length}</span><span>upcoming ${upcoming.length === 1 ? 'event' : 'events'}</span></li>
        <li><span class="big-number">${totalGoing}</span><span>RSVPs</span></li>
        <li><span class="big-number">${club?.members ?? '–'}</span><span>members</span></li>
      </ul>

      <a class="btn btn--primary btn--block btn--lg" href="#/create">${icons.create}Create event</a>

      <section class="section" aria-labelledby="upcoming-title">
        <h2 class="section-title" id="upcoming-title">Upcoming</h2>
        ${upcoming.length
          ? `<ul class="card-list" role="list">${upcoming.map((ev) => `<li>${row(ev, checkins[ev.id])}</li>`).join('')}</ul>`
          : emptyState({ title: 'No upcoming events', text: 'Create an event and share it to WhatsApp to get RSVPs.', actionLabel: 'Create event', actionHref: '#/create' })}
      </section>

      ${past.length ? `
      <section class="section" aria-labelledby="past-title">
        <h2 class="section-title" id="past-title">Past (${plural(past.length, 'event')})</h2>
        <ul class="card-list" role="list">${past.map((ev) => `<li>${row(ev, checkins[ev.id])}</li>`).join('')}</ul>
      </section>` : ''}

      <p class="hint">Posting for a different club? Change it on the <a href="#/profile">Profile</a> screen.</p>`;
  },
};
