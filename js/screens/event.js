/**
 * event.js — Screen 03: Event detail
 * Everything a student needs to decide and act: when, where (with
 * directions), cost, what to bring, how many are going. The RSVP button is
 * large and fixed at the bottom of the screen in the thumb zone (Fitts's law).
 * Also: Save, Share (WhatsApp-friendly text), Add to calendar (.ics with a
 * 1-hour reminder, or Google Calendar), and a visible notice when the
 * organiser has changed the time or venue.
 *
 * Phone (Figma 03): the poster runs across the top with round Back and
 * Share buttons on it, then the host and Follow button, the title, tags,
 * three facts with icon tiles, who is going and About. Save, Add to
 * calendar and RSVP sit in a bar fixed to the bottom of the screen; the
 * bottom navigation is hidden on this screen, as in the design.
 *
 * On a PC (Figma D03) the poster sits on the left and the details on the
 * right, with the host and Follow button at the top and the actions inline
 * under the description instead of in a fixed bar.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvent, updateText } from '../data.js';
import { downloadICS, googleCalendarLink } from '../calendar.js';
import { esc, formatDate, formatTimeRange, friendlyDate, directionsLink, appLink, eventStart, relativeTime, now, isDesktop, initials, formatLongDate } from '../utils.js';
import { friendsGoing } from '../recommend.js';
import { toggleRsvp, toggleSave, toggleFollow } from '../actions.js';
import { screenHeader } from '../components/layout.js';
import { eventMedia, emptyState } from '../components/eventCard.js';
import { initPosterMotion } from '../components/posterMotion.js';
import { initBackdropParallax } from '../components/backdropParallax.js';
import { icons, figIcon } from '../components/icons.js';
import { toast } from '../components/toast.js';

/** Message used for Share / Copy link, written to read well in WhatsApp. */
export function shareText(ev) {
  // *Bold* is WhatsApp formatting for the title.
  const lines = [
    `*${ev.title}*`,
    `${formatDate(ev.date)}, ${formatTimeRange(ev)}`,
    `${ev.venue}${ev.cost ? ` · ${ev.cost}` : ''}`,
  ];
  if (ev.club) lines.push(`By ${ev.club.name}`);
  lines.push('', 'Details and RSVP on CampusConnect:');
  return lines.join('\n');
}

/**
 * Shares an event: the Web Share API opens the phone's share sheet
 * (WhatsApp, Instagram, etc.). Where it is not available (most desktop
 * browsers) we copy the text and link to the clipboard instead.
 */
export async function shareEvent(ev) {
  const url = appLink(`#/event/${ev.id}`);
  const text = shareText(ev);
  if (navigator.share) {
    try {
      await navigator.share({ title: ev.title, text, url });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // user closed the share sheet
    }
  }
  await copyText(`${text}\n${url}`, 'Event link copied. Paste it into WhatsApp or Instagram.');
}

export async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    toast(successMessage);
  } catch {
    // Clipboard blocked (e.g. not HTTPS): show the text so it can be copied by hand.
    window.prompt('Copy this link:', text);
  }
}

export default {
  title: (id) => getEvent(id)?.title || 'Event',

  render(main, { param, refresh }) {
    const ev = getEvent(param);
    if (!ev) {
      main.innerHTML = `${screenHeader({ title: 'Event not found', back: '#/discover' })}
        ${emptyState({ title: 'We could not find this event', text: 'It may have been removed, or the link is incomplete.', actionLabel: 'Back to Discover', actionHref: '#/discover' })}`;
      return;
    }

    const isExec = store.getRole() === 'exec';
    const url = appLink(`#/event/${ev.id}`);
    const fillPercent = ev.capacity ? Math.min(100, Math.round((ev.going / ev.capacity) * 100)) : 0;
    const start = eventStart(ev);
    const soon = ev.start && start > now() && start - now() < 24 * 3600 * 1000;

    let rsvpButton;
    if (ev.isPast) {
      rsvpButton = '<button type="button" class="btn btn--primary btn--block btn--lg" disabled>This event has ended</button>';
    } else if (ev.isFull && !ev.isGoing) {
      rsvpButton = '<button type="button" class="btn btn--primary btn--block btn--lg" disabled>Event full</button>';
    } else {
      rsvpButton = `<button type="button" id="rsvp-btn" class="btn btn--block btn--lg ${ev.isGoing ? 'btn--going' : 'btn--primary'}" aria-pressed="${ev.isGoing}">
        ${ev.isGoing ? 'Going ✓ <span class="btn__sub">Tap to cancel</span>' : 'RSVP · I’m going'}</button>`;
    }

    const updateNotice = ev.update ? `<div class="notice notice--update" role="note">${icons.alert}<p>${esc(updateText(ev))}</p></div>` : '';
    const reminderNotice = soon && ev.isGoing ? `<div class="notice notice--reminder">${icons.bell}<p>Starts ${relativeTime(start)} at ${esc(ev.venue)}.</p></div>` : '';
    const calMenu = (withIcon = true) => `
          <details class="menu" id="cal-menu">
            <summary class="btn btn--secondary">${withIcon ? icons.calendar : ''}Add to calendar</summary>
            <div class="menu__panel">
              <button type="button" class="menu__item" id="ics-btn">${icons.download}<span>Download calendar file<small>Apple Calendar, Outlook, most phones. Includes a 1-hour reminder.</small></span></button>
              <a class="menu__item" href="${esc(googleCalendarLink(ev, url))}" target="_blank" rel="noopener" id="gcal-link">${icons.external}<span>Google Calendar<small>Opens in a new tab</small></span></a>
            </div>
          </details>`;
    const qrHint = ev.isGoing ? `<p class="hint">${icons.qr}<span>Your check-in code is in <a href="#/my-events">My events</a>. Show it at the door to earn a passport stamp.</span></p>` : '';
    const desktop = isDesktop();
    // The poster again, enlarged and blurred, behind the whole page, and the same
    // layer once more on top for the fade at the screen edges (both decorative).
    const backdrop = ev.poster ? ['ebackdrop', 'ebackdrop edge-fade']
      .map((cls) => `<div class="${cls}" aria-hidden="true"><img src="${esc(ev.poster)}" alt="" data-fallback></div>`).join('') : '';
    const following = store.get(KEYS.follows, []).includes(ev.clubId);
    const friends = ev.isPast ? 0 : friendsGoing(ev);
    const followBtn = !isExec && ev.club
      ? `<button type="button" class="chip host__follow" id="follow-btn" aria-pressed="${following}">${following ? `${icons.check}Following` : 'Follow'}<span class="sr-only"> ${esc(ev.club.name)}</span></button>`
      : '';
    const tagList = `<ul class="ptags" aria-label="Categories">${[...new Set([...(ev.tags || []), ...(ev.subTags || [])])].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;

    if (desktop) {
      const back = isExec ? { href: '#/dashboard', label: 'Back to Dashboard' } : { href: '#/discover', label: 'Back to Discover' };
      const spots = ev.capacity ? ` · ${ev.isFull ? 'no spots left' : `${ev.spotsLeft} spot${ev.spotsLeft === 1 ? '' : 's'} left`}` : '';
      const deskRsvp = rsvpButton.replace(' btn--block btn--lg', ' btn--wide').replace('<span class="btn__sub">Tap to cancel</span>', '<span class="sr-only">. Click to cancel</span>');
      main.innerHTML = `${backdrop}
        <a class="dback" href="${back.href}">${icons.back}${back.label}</a>
        <div class="ddetail">
          <div class="ddetail__poster">${eventMedia(ev, 'ddetail__media', { animate: true, detail: true })}</div>
          <div class="ddetail__body">
            <div class="host">
              <span class="host__avatar" aria-hidden="true">${esc(initials(ev.club?.name || 'Club'))}</span>
              <p class="host__text"><span>Hosted by</span><a href="#/club/${esc(ev.clubId)}">${esc(ev.club?.name || 'Club')}</a></p>
              ${followBtn}
              <button type="button" class="round-btn" id="share-btn" aria-label="Share event">${icons.upload}</button>
            </div>
            <h1 class="screen-title ddetail__title" tabindex="-1">${esc(ev.title)}</h1>
            ${tagList}
            ${updateNotice}${reminderNotice}
            <dl class="dfacts">
              <div class="dfact"><span class="dfact__icon" aria-hidden="true">${icons.calendar}</span><dt class="sr-only">When</dt>
                <dd><strong>${esc(formatLongDate(ev.date))}${friendlyDate(ev.date) !== formatDate(ev.date) ? ` · ${esc(friendlyDate(ev.date))}` : ''}</strong><span>${esc(formatTimeRange(ev))}</span></dd></div>
              <div class="dfact"><span class="dfact__icon" aria-hidden="true">${icons.pin}</span><dt class="sr-only">Where</dt>
                <dd><strong>${esc(ev.venue)}</strong><a href="${directionsLink(ev.venue)}" target="_blank" rel="noopener">Get directions<span class="sr-only"> (opens Google Maps)</span></a></dd></div>
              <div class="dfact"><span class="dfact__icon" aria-hidden="true">${icons.ticket}</span><dt class="sr-only">Cost and what to bring</dt>
                <dd><strong>${esc(!ev.cost || /^free$/i.test(ev.cost) ? 'Free entry' : ev.cost)}</strong><span>Bring: ${esc(ev.bring || 'nothing')}</span></dd></div>
            </dl>
            <p class="going-line">
              <span class="avatars" aria-hidden="true"><span></span><span></span><span></span></span>
              <span><strong>${ev.going} going</strong>${friends && !isExec ? ` · ${friends} friend${friends === 1 ? '' : 's'}` : ''}${esc(spots)}</span>
            </p>
            ${ev.capacity ? `<span class="meter meter--desk" aria-hidden="true"><span style="width:${fillPercent}%"></span></span>` : ''}
            <section class="dabout" aria-labelledby="about-title">
              <h2 class="dabout__title" id="about-title">About</h2>
              <p class="prose">${esc(ev.description)}</p>
            </section>
            ${!ev.isPast && ev.isFull && !ev.isGoing ? '<p class="hint">This event is full. Save it to keep it in My events.</p>' : ''}
            <div class="dactions">
              <button type="button" id="save-btn" class="square-btn" aria-pressed="${ev.isSaved}" aria-label="${ev.isSaved ? 'Saved. Remove from saved' : 'Save event'}">${ev.isSaved ? icons.bookmarkFilled : icons.bookmark}</button>
              ${calMenu()}
              ${deskRsvp}
            </div>
            ${qrHint}
          </div>
        </div>`;
    } else {
      // Phone (Figma 03). Short labels so three actions fit in one row.
      let phoneRsvp;
      if (ev.isPast) phoneRsvp = '<button type="button" class="btn btn--primary" disabled>Ended</button>';
      else if (ev.isFull && !ev.isGoing) phoneRsvp = '<button type="button" class="btn btn--primary" disabled>Full</button>';
      else {
        phoneRsvp = `<button type="button" id="rsvp-btn" class="btn ${ev.isGoing ? 'btn--going' : 'btn--primary'}" aria-pressed="${ev.isGoing}">
          ${ev.isGoing ? 'Going ✓<span class="sr-only">. Tap to cancel</span>' : 'RSVP<span class="sr-only">, I’m going</span>'}</button>`;
      }
      const free = !ev.cost || /^free$/i.test(ev.cost);
      const bring = ev.bring && !/^nothing$/i.test(ev.bring)
        ? `Bring ${ev.bring.charAt(0).toLowerCase()}${ev.bring.slice(1).replace(/\s*\(optional\)$/i, '')}`
        : 'Nothing to bring';
      const fewSpots = ev.capacity && !ev.isPast && (ev.isFull || ev.spotsLeft <= 10)
        ? ` · ${ev.isFull ? 'no spots left' : `${ev.spotsLeft} spot${ev.spotsLeft === 1 ? '' : 's'} left`}` : '';
      main.innerHTML = `${backdrop}
      <div class="ehero">
        ${eventMedia(ev, 'ehero__media', { animate: true, detail: true })}
        <button type="button" class="hero-btn hero-btn--back" data-back="${isExec ? '#/dashboard' : '#/discover'}" aria-label="Back">${figIcon('back')}</button>
        <button type="button" class="hero-btn hero-btn--share" id="share-btn" aria-label="Share event">${figIcon('share')}</button>
      </div>

      <div class="edetail">
        <div class="host">
          <span class="host__avatar" aria-hidden="true">${esc(initials(ev.club?.name || 'Club'))}</span>
          <p class="host__text"><span>Hosted by</span><a href="#/club/${esc(ev.clubId)}">${esc(ev.club?.name || 'Club')}</a></p>
          ${followBtn}
        </div>
        <h1 class="screen-title" tabindex="-1">${esc(ev.title)}</h1>
        ${tagList}
        ${updateNotice}${reminderNotice}
        <dl class="dfacts">
          <div class="dfact"><span class="dfact__icon" aria-hidden="true">${figIcon('calendar')}</span><dt class="sr-only">When</dt>
            <dd><strong>${esc(formatLongDate(ev.date))}</strong><span>${friendlyDate(ev.date) !== formatDate(ev.date) ? `${esc(friendlyDate(ev.date))} · ` : ''}${esc(formatTimeRange(ev))}</span></dd></div>
          <div class="dfact"><span class="dfact__icon" aria-hidden="true">${figIcon('pin')}</span><dt class="sr-only">Where</dt>
            <dd><strong>${esc(ev.venue)}</strong><a href="${directionsLink(ev.venue)}" target="_blank" rel="noopener">Get directions<span class="sr-only"> (opens Google Maps)</span></a></dd></div>
          <div class="dfact"><span class="dfact__icon" aria-hidden="true">${figIcon('ticket')}</span><dt class="sr-only">Cost and what to bring</dt>
            <dd><strong>${esc(free ? 'Free entry' : ev.cost)}</strong><span>${esc(bring)}</span></dd></div>
        </dl>
        <p class="going-line">
          <span class="avatars avatars--initials" aria-hidden="true"><span>KA</span><span>EB</span><span>AM</span></span>
          <span><strong>${ev.going} going</strong>${friends && !isExec ? ` · ${friends} friend${friends === 1 ? '' : 's'}` : ''}${esc(fewSpots)}</span>
        </p>
        <section class="dabout" aria-labelledby="about-title">
          <h2 class="dabout__title" id="about-title">About</h2>
          <p class="prose">${esc(ev.description)}</p>
        </section>
        ${qrHint}
      </div>

      <div class="sticky-cta ebar">
        ${!ev.isPast && ev.isFull && !ev.isGoing ? '<p class="sticky-cta__note">This event is full. Save it to keep it in My events.</p>' : ''}
        <div class="ebar__row">
          <button type="button" id="save-btn" class="square-btn" aria-pressed="${ev.isSaved}" aria-label="${ev.isSaved ? 'Saved. Remove from saved' : 'Save event'}">${ev.isSaved ? icons.bookmarkFilled : figIcon('bookmark')}</button>
          ${calMenu(false)}
          ${phoneRsvp}
        </div>
      </div>`;
    }

    /* ---- RSVP, Save, Follow (shared with other screens, see actions.js) ---- */
    main.querySelector('#rsvp-btn')?.addEventListener('click', () => toggleRsvp(ev, refresh));
    main.querySelector('#save-btn').addEventListener('click', () => toggleSave(ev, refresh));
    main.querySelector('#follow-btn')?.addEventListener('click', () => toggleFollow(ev.club, refresh));

    /* ---- Calendar ---- */
    const menu = main.querySelector('#cal-menu');
    main.querySelector('#ics-btn').addEventListener('click', () => {
      downloadICS(ev, url);
      menu.open = false;
      toast('Calendar file downloaded. Open it to add the event with a 1-hour reminder.');
    });
    main.querySelector('#gcal-link').addEventListener('click', () => { menu.open = false; });
    // When the menu opens, scroll so its options are not hidden behind the
    // fixed RSVP bar (the panel has a scroll-margin the size of that bar).
    menu.addEventListener('toggle', () => {
      if (!menu.open) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      menu.querySelector('.menu__panel').scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    });
    // Close the menu with Escape or by clicking elsewhere.
    const closeMenu = (e) => {
      if (!menu.open) return;
      if (e.type === 'keydown' && e.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus(); }
      if (e.type === 'click' && !menu.contains(e.target)) menu.open = false;
    };
    document.addEventListener('keydown', closeMenu);
    document.addEventListener('click', closeMenu);

    /* ---- Share ---- */
    main.querySelector('#share-btn').addEventListener('click', () => shareEvent(ev));

    const stopMotion = initPosterMotion(main);
    const stopParallax = initBackdropParallax(main);
    return () => {
      stopMotion();
      stopParallax();
      document.removeEventListener('keydown', closeMenu);
      document.removeEventListener('click', closeMenu);
    };
  },
};
