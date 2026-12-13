/**
 * eventCard.js
 * The one event card used everywhere (Discover, club profile, My events,
 * dashboard preview, create-event live preview). Using a single component
 * keeps the layout, wording and badges consistent across screens.
 *
 * Card anatomy: the event's poster (or a coloured category block if the
 * poster file is missing) on the left, then reason label, title, club, date
 * and time, venue, and
 * status badges ("Going", "Updated", "Full"). The whole card is clickable
 * through the title link, which is stretched over the card (large target,
 * Fitts's law) while keeping a single, clearly named link for screen readers.
 */
import { esc, categoryColor, formatWhen, formatDate, formatTime } from '../utils.js';
import { icons, figIcon } from './icons.js';
import { hasMotion, posterStage, motionToggle } from './posterMotion.js';

/** Coloured category block, with the category printed on it (not colour alone). */
export function categoryBlock(ev, extraClass = '') {
  const cat = ev.category || (ev.tags && ev.tags[0]) || 'Arts';
  return `<div class="cat-block ${extraClass}" style="--cat:${categoryColor(cat)}">
      <span class="cat-block__label">${esc(cat)}</span>
    </div>`;
}

/**
 * Media area: the poster image for featured events, otherwise the category
 * block. The block is always rendered underneath; if a poster file is
 * missing, app.js removes the broken <img> and the block shows instead.
 *
 * With { animate: true }, a poster that has Figma animations (posterMotion.js)
 * is drawn in a box of the poster's exact shape with its moving layers on
 * top, plus a Pause / Play button. Used for the large posters only; small
 * thumbnails stay still. The screen must call initPosterMotion().
 * { detail: true } (event detail screen) also animates posters that move
 * only there; see posterMotion.js.
 */
export function eventMedia(ev, extraClass = '', { animate = false, detail = false } = {}) {
  const block = categoryBlock(ev);
  const img = ev.poster
    ? `<img class="poster-img" src="${esc(ev.poster)}" alt="Poster for ${esc(ev.title)}" loading="lazy" data-fallback>`
    : '';
  const shift = posterShift(ev);
  if (animate && hasMotion(ev, { detail })) {
    return `<div class="event-media is-animated ${extraClass}"${shift}>${block}
      <div class="aposter" data-motion="${esc(ev.poster)}">${img}${posterStage(ev)}</div>
      ${motionToggle()}
    </div>`;
  }
  return `<div class="event-media ${extraClass}"${shift}>${block}${img}</div>`;
}

/**
 * Where a poster is cropped in short media boxes (cards, event and club
 * banners): `posterShift` in sample-data.json moves the poster up by that
 * percentage of its height, matching the crops in the Figma phone screens.
 */
export function posterShift(ev) {
  const n = Number(ev.posterShift);
  return n > 0 ? ` style="--poster-shift:${n}%"` : '';
}

/** Small status badges. Each has text, not just colour. */
export function eventBadges(ev) {
  const badges = [];
  if (ev.isGoing) badges.push(`<span class="badge badge--going">${icons.check}Going</span>`);
  if (ev.update) badges.push(`<span class="badge badge--updated">${icons.alert}Updated</span>`);
  if (ev.isFull && !ev.isGoing) badges.push('<span class="badge badge--full">Full</span>');
  if (ev.isSaved && !ev.isGoing) badges.push(`<span class="badge">${icons.bookmark}Saved</span>`);
  return badges.length ? `<div class="badges">${badges.join('')}</div>` : '';
}

/**
 * @param {object} ev       enriched event from data.js
 * @param {object} options  { reason, reasonKind, headingLevel, href, extra }
 */
export function eventCard(ev, { reason = '', reasonKind = '', headingLevel = 3, href, extra = '' } = {}) {
  const h = `h${headingLevel}`;
  const link = href ?? `#/event/${encodeURIComponent(ev.id)}`;
  const clubName = ev.club ? ev.club.name : 'Club';
  return `
  <article class="card event-card${ev.isPast ? ' is-past' : ''}">
    ${eventMedia(ev, 'event-card__media')}
    <div class="event-card__body">
      ${reason ? `<p class="reason reason--${esc(reasonKind)}">${esc(reason)}</p>` : ''}
      <${h} class="event-card__title"><a class="stretched-link" href="${esc(link)}">${esc(ev.title || 'Untitled event')}</a></${h}>
      <p class="event-card__club">${esc(clubName)}</p>
      <p class="meta">${icons.clock}<span>${esc(formatWhen(ev))}</span></p>
      <p class="meta">${icons.pin}<span>${esc(ev.venue || 'Venue to be confirmed')}</span></p>
      ${eventBadges(ev)}
      ${extra}
    </div>
  </article>`;
}

/* --------------------------------------------------------------- PC cards */

/**
 * Large card for the PC Discover grid (Figma D02 "For you"): poster or
 * category block on top, reason label, title, when and where, then club and
 * number going.
 */
export function featureCard(ev, { reason = '', reasonKind = '' } = {}) {
  const where = ev.venue ? ` · ${ev.venue}` : '';
  return `
  <article class="card dcard${ev.isPast ? ' is-past' : ''}">
    ${eventMedia(ev, 'dcard__media', { animate: true })}
    <div class="dcard__body">
      ${reason ? `<p class="reason reason--${esc(reasonKind)}">${esc(reason)}</p>` : ''}
      <h3 class="dcard__title"><a class="stretched-link" href="#/event/${encodeURIComponent(ev.id)}">${esc(ev.title)}</a></h3>
      <p class="dcard__meta">${esc(formatWhen(ev))}${esc(where)}</p>
      <p class="dcard__foot"><span>${esc(ev.club?.name || '')}</span><span class="dcard__going">${ev.going} going</span></p>
      ${eventBadges(ev)}
    </div>
  </article>`;
}

/** Compact row with a date badge (Figma D02 "More this week"). */
export function dateRow(ev, badge) {
  return `
  <article class="card drow">
    <p class="datebox" aria-hidden="true"><span class="datebox__day">${esc(badge.day)}</span><span class="datebox__num">${badge.num}</span></p>
    <div class="drow__text">
      <h3 class="drow__title"><a class="stretched-link" href="#/event/${encodeURIComponent(ev.id)}">${esc(ev.title)}</a></h3>
      <p class="drow__meta"><span class="sr-only">${esc(formatDate(ev.date))}, </span>${esc(ev.start ? formatTime(ev.start) : (ev.timeNote || 'Time to be confirmed'))} · ${esc(ev.venue)} · ${esc(ev.club?.name || '')}</p>
      ${eventBadges(ev)}
    </div>
  </article>`;
}

/** Row with an optional poster thumbnail and a chevron (Figma D05 "Upcoming events"). */
export function linkRow(ev, meta) {
  return `
  <article class="card lrow">
    ${posterThumb(ev, 'lrow__thumb')}
    <div class="lrow__text">
      <h3 class="lrow__title"><a class="stretched-link" href="#/event/${encodeURIComponent(ev.id)}">${esc(ev.title)}</a></h3>
      <p class="lrow__meta">${esc(meta)}</p>
    </div>
    <span class="lrow__chev">${figIcon('chevron')}</span>
  </article>`;
}

/**
 * Small square poster thumbnail (club profile, My events). For the featured
 * posters Figma zooms in so the big title fills the square; the other
 * posters (title in the top-left corner) show their top part unzoomed. The
 * category colour shows if the poster file is missing.
 */
export function posterThumb(ev, extraClass = '') {
  const cat = ev.category || (ev.tags && ev.tags[0]) || 'Arts';
  return `<span class="pthumb${ev.featured ? ' pthumb--zoom' : ''} ${extraClass}" style="--cat:${categoryColor(cat)}" aria-hidden="true">${ev.poster ? `<img src="${esc(ev.poster)}" alt="" loading="lazy" data-fallback>` : ''}</span>`;
}

/** Friendly empty state with an optional call to action. */
export function emptyState({ title, text, actionLabel, actionHref, icon = icons.sparkle }) {
  return `
  <div class="empty">
    <div class="empty__icon">${icon}</div>
    <p class="empty__title">${esc(title)}</p>
    ${text ? `<p class="empty__text">${esc(text)}</p>` : ''}
    ${actionLabel ? `<a class="btn btn--secondary" href="${esc(actionHref)}">${esc(actionLabel)}</a>` : ''}
  </div>`;
}
