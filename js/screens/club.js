/**
 * club.js — Screen 05: Club profile
 * What the club does, when it meets, how to join and its upcoming events.
 * Follow: events from followed clubs get the "From a club you follow"
 * reason label and a scoring boost in "This week for you".
 *
 * On a PC (Figma D05) a banner runs across the top, then the club name and
 * Follow button, with About on the left and upcoming events on the right.
 */
import * as store from '../store.js';
import { getClub, getClubs, getClubEvents } from '../data.js';
import { esc, categoryColor, eventStart, isDesktop, formatDate, formatTime } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { eventCard, emptyState, linkRow } from '../components/eventCard.js';
import { icons } from '../components/icons.js';
import { toggleFollow } from '../actions.js';
import { clubAvatar } from './clubs.js';

export default {
  title: (id) => getClub(id)?.name || 'Club',

  render(main, { param, refresh }) {
    const club = getClub(param);
    if (!club) {
      main.innerHTML = `${screenHeader({ title: 'Club not found', back: '#/clubs' })}
        ${emptyState({ title: 'We could not find this club', actionLabel: 'See all clubs', actionHref: '#/clubs' })}`;
      return;
    }
    const following = store.isFollowing(club.id);
    const events = getClubEvents(club.id).filter((e) => !e.isPast).sort((a, b) => eventStart(a) - eventStart(b));
    const isStudent = store.getRole() === 'student';

    if (isDesktop()) {
      // Banner: the poster of one of the club's events if there is one, else its category colour.
      const withPoster = getClubEvents(club.id).find((e) => e.poster);
      const size = club.members ? `${club.members} members` : 'University department';
      main.innerHTML = `
        <div class="cbanner" style="--cat:${categoryColor(club.category)}">
          ${withPoster ? `<img src="${esc(withPoster.poster)}" alt="" data-fallback>` : ''}
          <a class="cbanner__back" href="#/clubs" aria-label="Back to Clubs">${icons.back}</a>
        </div>
        <div class="chead">
          ${clubAvatar(club, getClubs().indexOf(club), 'avatar--xl')}
          <div class="chead__text">
            <h1 class="screen-title chead__title" tabindex="-1">${esc(club.name)}</h1>
            <p class="chead__meta">${esc(club.category)} · ${esc(size)}</p>
          </div>
          ${isStudent ? `<button type="button" id="follow-btn" class="btn btn--wide ${following ? 'btn--secondary' : 'btn--primary'}" aria-pressed="${following}">
            ${following ? `${icons.check}Following<span class="sr-only">. Click to unfollow</span>` : 'Follow club'}</button>` : ''}
        </div>
        <div class="ccols">
          <section class="ccols__about" aria-labelledby="about-title">
            <h2 class="dabout__title" id="about-title">About</h2>
            <p class="prose">${esc(club.description)}</p>
            <dl class="dfacts">
              <div class="dfact"><span class="dfact__icon" aria-hidden="true">${icons.clock}</span><dt class="sr-only">Meets</dt>
                <dd><strong>Meets</strong><span>${esc(club.meets)}</span></dd></div>
              <div class="dfact"><span class="dfact__icon" aria-hidden="true">${icons.join}</span><dt class="sr-only">How to join</dt>
                <dd><strong>How to join</strong><span>${esc(club.howToJoin)}</span></dd></div>
            </dl>
          </section>
          <section class="ccols__events" aria-labelledby="club-events-title">
            <h2 class="mlabel" id="club-events-title">Upcoming events</h2>
            ${events.length
              ? `<ul class="lrows" role="list">${events.map((ev) => `<li>${linkRow(ev, `${formatDate(ev.date)} · ${ev.start ? formatTime(ev.start) : (ev.timeNote || 'Time to be confirmed')}`)}</li>`).join('')}</ul>`
              : emptyState({ title: 'No upcoming events yet', text: following ? 'You will see new events from this club in your feed.' : 'Follow the club to see its new events in your feed.' })}
          </section>
        </div>`;
      main.querySelector('#follow-btn')?.addEventListener('click', () => toggleFollow(club, refresh));
      return;
    }

    main.innerHTML = `
      ${screenHeader({ title: club.name, back: '#/clubs' })}
      <div class="club-hero" style="--cat:${categoryColor(club.category)}">
        <span class="tag tag--inverse">${esc(club.category)}</span>
        <p>${club.members ? `${club.members} members` : 'University department'}${following ? ' · You follow this club' : ''}</p>
      </div>

      <p class="prose lead">${esc(club.description)}</p>

      <dl class="facts">
        <div class="fact">${icons.clock}<dt>Meets</dt><dd>${esc(club.meets)}</dd></div>
        <div class="fact">${icons.people}<dt>How to join</dt><dd>${esc(club.howToJoin)}</dd></div>
      </dl>

      <section class="section" aria-labelledby="club-events-title">
        <h2 class="section-title" id="club-events-title">Upcoming events</h2>
        ${events.length
          ? `<ul class="card-list" role="list">${events.map((ev) => `<li>${eventCard(ev)}</li>`).join('')}</ul>`
          : emptyState({ title: 'No upcoming events yet', text: following ? 'You will see new events from this club in your feed.' : 'Follow the club to see its new events in your feed.' })}
      </section>

      ${isStudent ? `
      <div class="sticky-cta">
        <button type="button" id="follow-btn" class="btn btn--block btn--lg ${following ? 'btn--going' : 'btn--primary'}" aria-pressed="${following}">
          ${following ? `${icons.check} Following <span class="btn__sub">Tap to unfollow</span>` : 'Follow club'}</button>
      </div>` : ''}`;

    main.querySelector('#follow-btn')?.addEventListener('click', () => toggleFollow(club, refresh));
  },
};
