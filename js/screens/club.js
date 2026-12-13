/**
 * club.js — Screen 05: Club profile
 * What the club does, when it meets, how to join and its upcoming events.
 * Follow: events from followed clubs get the "From a club you follow"
 * reason label and a scoring boost in "This week for you".
 *
 * Phone (Figma 05): a poster banner with a round Back button, the club's
 * avatar, name and size, a full-width Follow button, the description, when
 * it meets and how to join, then its upcoming events as rows.
 *
 * On a PC (Figma D05) a banner runs across the top, then the club name and
 * Follow button, with About on the left and upcoming events on the right.
 */
import * as store from '../store.js';
import { getClub, getClubs, getClubEvents } from '../data.js';
import { esc, categoryColor, eventStart, isDesktop, formatDate, formatTime } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { emptyState, linkRow } from '../components/eventCard.js';
import { icons, figIcon } from '../components/icons.js';
import { toggleFollow } from '../actions.js';
import { clubAvatar, meetsWhen } from './clubs.js';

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
    // Banner: the poster of one of the club's events if there is one, else its category colour.
    const withPoster = getClubEvents(club.id).find((e) => e.poster);
    const size = club.members ? `${club.members} members` : 'University department';
    const eventRows = events.length
      ? `<ul class="lrows" role="list">${events.map((ev) => `<li>${linkRow(ev, `${formatDate(ev.date)} · ${ev.start ? formatTime(ev.start) : (ev.timeNote || 'Time to be confirmed')}`)}</li>`).join('')}</ul>`
      : emptyState({ title: 'No upcoming events yet', text: following ? 'You will see new events from this club in your feed.' : 'Follow the club to see its new events in your feed.' });

    if (isDesktop()) {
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
            ${eventRows}
          </section>
        </div>`;
      main.querySelector('#follow-btn')?.addEventListener('click', () => toggleFollow(club, refresh));
      return;
    }

    // Phone (Figma 05).
    const [when, room] = [meetsWhen(club), String(club.meets || '').split(' · ')[1] || ''];
    const shift = withPoster && Number(withPoster.posterShift) > 0 ? `--poster-shift:${Number(withPoster.posterShift)}%` : '';
    main.innerHTML = `
      <div class="cbanner" style="--cat:${categoryColor(club.category)};${shift}">
        ${withPoster ? `<img src="${esc(withPoster.poster)}" alt="" data-fallback>` : ''}
        <button type="button" class="hero-btn hero-btn--back" data-back="#/clubs" aria-label="Back to Clubs">${figIcon('back')}</button>
      </div>
      <div class="cprofile">
        <div class="cident">
          ${clubAvatar(club, getClubs().indexOf(club), 'avatar--lg')}
          <div class="cident__text">
            <h1 class="screen-title cident__title" tabindex="-1">${esc(club.name)}</h1>
            <p class="cident__meta">${esc(club.category)} · ${esc(size)}</p>
          </div>
        </div>
        ${isStudent ? `<button type="button" id="follow-btn" class="btn btn--block ${following ? 'btn--secondary' : 'btn--primary'}" aria-pressed="${following}">
          ${following ? `${icons.check}Following<span class="sr-only">. Tap to unfollow</span>` : 'Follow club'}</button>` : ''}
        <p class="prose cprofile__desc">${esc(club.description)}</p>
        <dl class="dfacts">
          <div class="dfact"><span class="dfact__icon" aria-hidden="true">${figIcon('clock')}</span><dt class="sr-only">Meets</dt>
            <dd><strong>Meets ${esc(when)}</strong>${room ? `<span>${esc(room)}</span>` : ''}</dd></div>
          <div class="dfact"><span class="dfact__icon" aria-hidden="true">${figIcon('join')}</span><dt class="sr-only">How to join</dt>
            <dd><strong>How to join</strong><span>${esc(club.howToJoin)}</span></dd></div>
        </dl>
        <section class="cprofile__events" aria-labelledby="club-events-title">
          <h2 class="mlabel" id="club-events-title">Upcoming events</h2>
          ${eventRows}
        </section>
      </div>`;

    main.querySelector('#follow-btn')?.addEventListener('click', () => toggleFollow(club, refresh));
  },
};
