/**
 * passport.js — Screen 07: Campus passport
 * One pixel-art stamp per event the student checked in to, a count, and an
 * attendance record (event, date, club). Stamps are the only pixel art in
 * the app besides the app icon. Each stamp has a visible text label and alt
 * text, so the category is never shown by colour alone.
 */
import * as store from '../store.js';
import { getEvent } from '../data.js';
import { esc, formatDate, stampImage, plural, CATEGORIES } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { icons } from '../components/icons.js';

export default {
  title: 'Passport',
  roles: ['student'],

  render(main) {
    const checkins = store.getCheckins();
    // Newest stamp first.
    const stamps = Object.entries(checkins)
      .map(([id, at]) => ({ ev: getEvent(id), at }))
      .filter((s) => s.ev)
      .sort((a, b) => new Date(b.at) - new Date(a.at));
    const categoriesTried = new Set(stamps.map((s) => s.ev.category));

    const locked = CATEGORIES.filter((c) => !categoriesTried.has(c));

    // Same markup on phone and PC (Figma D07): three numbers, the stamp
    // tiles (earned first, then one locked tile per category not tried yet),
    // a nudge towards the next category, and the attendance record.
    main.innerHTML = `
      ${screenHeader({ title: 'Campus passport' })}
      <ul class="stats pstats" role="list">
        <li><span class="big-number">${stamps.length}</span>${stamps.length === 1 ? 'event' : 'events'} attended</li>
        <li><span class="big-number">${categoriesTried.size}</span>${categoriesTried.size === 1 ? 'category' : 'categories'} tried</li>
        <li><span class="big-number">${locked.length}</span>${locked.length === 1 ? 'stamp' : 'stamps'} to unlock</li>
      </ul>

      <section class="section" aria-labelledby="stamps-title">
        <h2 class="mlabel" id="stamps-title">Stamps</h2>
        ${stamps.length ? '' : '<p class="hint">RSVP to an event, then show your check-in code at the door. Each event you attend adds a stamp here.</p>'}
        <ul class="stamp-grid" role="list">
          ${stamps.map(({ ev }) => `
            <li class="stamp">
              <img src="${stampImage(ev.category)}" alt="${esc(ev.category)} stamp" width="56" height="56">
              <span class="stamp__title">${esc(ev.title)}</span>
              <span class="stamp__cat">${esc(ev.category)}</span>
            </li>`).join('')}
          ${locked.map((c) => `
            <li class="stamp stamp--locked">
              <span class="stamp__q" aria-hidden="true">?</span>
              <span class="stamp__cat">Locked<span class="sr-only">: ${esc(c)} stamp</span></span>
            </li>`).join('')}
        </ul>
        ${locked.length ? `<p class="next-pill">${icons.sparkle}<span>Next: try ${/^[AEIOU]/i.test(locked[0]) ? 'an' : 'a'} ${esc(locked[0])} event to unlock a new stamp</span></p>` : '<p class="next-pill">You have a stamp from every category. Well done!</p>'}
        ${stamps.length ? '' : '<a class="btn btn--secondary" href="#/discover">Find an event</a>'}
      </section>

      ${stamps.length ? `
      <section class="section" aria-labelledby="record-title">
        <h2 class="mlabel" id="record-title">Attendance record</h2>
        <table class="record">
          <caption class="sr-only">Events you checked in to: ${plural(stamps.length, 'event')}</caption>
          <thead><tr><th scope="col">Event</th><th scope="col">Date</th><th scope="col">Club</th></tr></thead>
          <tbody>
            ${stamps.map(({ ev }) => `<tr>
              <th scope="row"><a href="#/event/${esc(ev.id)}">${esc(ev.title)}</a></th>
              <td>${esc(formatDate(ev.date))}</td>
              <td>${esc(ev.club?.name || '')}</td></tr>`).join('')}
          </tbody>
        </table>
      </section>` : ''}`;
  },
};
