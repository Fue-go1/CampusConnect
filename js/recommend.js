/**
 * recommend.js
 * The "This week for you" logic: timetable clash check, scoring and the
 * reason label shown on each card. Pure functions with no DOM or storage
 * access, so they are easy to test (see tools/test-logic.mjs).
 */
import { eventStart, eventEnd, startOfDay, addDays, now } from './utils.js';

/** Weekdays and hours of the timetable grid on the set-up screen. */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };
export const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]; // slot 8 = 8:00 to 9:00, ... 17 = 17:00 to 18:00

/** Key used to store a busy slot, e.g. "Tue-14" for Tuesday 14:00 to 15:00. */
export const slotKey = (day, hour) => `${day}-${hour}`;

/** Days of the week as returned by Date.getDay() (0 = Sunday). */
const JS_DAY_TO_KEY = [null, 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', null];

/**
 * Timetable clash check.
 * An event clashes if it overlaps any busy one-hour slot on the same weekday.
 *   - Weekend events never clash (the grid only covers Monday to Friday).
 *   - Events without a confirmed start time are skipped: we cannot know.
 *   - Two ranges overlap when each one starts before the other ends:
 *       eventStart < slotEnd  AND  eventEnd > slotStart
 *     so an event 17:00 to 18:30 clashes with the 17:00 slot, but an event
 *     that starts exactly at 18:00 does not clash with the 17:00 slot.
 */
export function clashes(ev, busy) {
  if (!ev.start || !busy || busy.length === 0) return false;
  const day = JS_DAY_TO_KEY[eventStart(ev).getDay()];
  if (!day) return false;
  const [sh, sm] = ev.start.split(':').map(Number);
  const startMin = sh * 60 + sm;
  let endMin = startMin + 60;
  if (ev.end) {
    const [eh, em] = ev.end.split(':').map(Number);
    endMin = eh * 60 + em;
  }
  return busy.some((key) => {
    const [d, h] = key.split('-');
    if (d !== day) return false;
    const slotStart = Number(h) * 60;
    const slotEnd = slotStart + 60;
    return startMin < slotEnd && endMin > slotStart;
  });
}

/**
 * Fake "friends going" count for the prototype. It is derived from the
 * event id so it stays the same on every visit, and it is never more than
 * the number of people actually going.
 */
export function friendsGoing(ev) {
  let hash = 0;
  for (const ch of String(ev.id)) hash = (hash * 31 + ch.charCodeAt(0)) % 9973;
  return Math.min(hash % 6, ev.going || 0);
}

/** Events that have not ended and start within the next 7 days. */
export function thisWeek(events, at = now()) {
  const limit = addDays(startOfDay(at), 7);
  return events.filter((ev) => eventEnd(ev) > at && eventStart(ev) < limit);
}

const byDate = (a, b) => eventStart(a.event) - eventStart(b.event);
const popularity = (ev) => (ev.capacity ? ev.going / ev.capacity : 0);

/**
 * Builds the "This week for you" list.
 *
 * Scoring (higher is better), used to pick the most relevant few events:
 *   +3  the event is from a club the student follows
 *   +2  for each of the event's tags the student picked as an interest
 *   +1  four or more friends are going
 *   +3  the event was published by a club executive in the last 2 days
 *       (so a brand-new event is not pushed out by older, fuller ones)
 *   +0..1  how full the event is (a light popularity signal)
 * Events that clash with the timetable are removed before scoring.
 * The top `limit` events are then shown in date order (easier to scan),
 * followed by one "Try something new" event from a category the student
 * did not pick, to avoid a filter bubble.
 *
 * If the student skipped set-up (no interests and no follows) we show the
 * most popular events this week instead.
 *
 * Returns { items: [{ event, reason, kind }], hiddenByClash: number }.
 */
export function recommend(events, { interests = [], busy = [], follows = [] } = {}, { limit = 5, at = now() } = {}) {
  const week = thisWeek(events, at);
  const free = week.filter((ev) => !clashes(ev, busy));
  const hiddenByClash = week.length - free.length;

  if (interests.length === 0 && follows.length === 0) {
    const items = [...free]
      .sort((a, b) => b.going - a.going)
      .slice(0, limit)
      .map((event) => ({ event, reason: 'Popular this week', kind: 'popular' }))
      .sort(byDate);
    return { items, hiddenByClash };
  }

  const scored = [];
  for (const ev of free) {
    const matched = (ev.tags || []).filter((t) => interests.includes(t));
    const followed = follows.includes(ev.clubId);
    if (!matched.length && !followed) continue;
    const friends = friendsGoing(ev);
    const fresh = ev.createdAt && at - new Date(ev.createdAt) < 2 * 24 * 3600 * 1000;
    const score = (followed ? 3 : 0) + matched.length * 2 + (friends >= 4 ? 1 : 0) + (fresh ? 3 : 0) + popularity(ev);

    // The reason label explains *why* the event is here (the strongest reason wins).
    let reason;
    let kind;
    if (followed) { reason = 'From a club you follow'; kind = 'follow'; }
    else if (friends >= 4) { reason = `${friends} friends are going`; kind = 'friends'; }
    else { reason = `Because you picked ${matched[0]}`; kind = 'interest'; }
    scored.push({ event: ev, reason, kind, score });
  }

  const items = scored.sort((a, b) => b.score - a.score).slice(0, limit).sort(byDate);

  // One "Try something new" pick: no shared interest, not from a followed club.
  const newPick = free
    .filter((ev) => !(ev.tags || []).some((t) => interests.includes(t)) && !follows.includes(ev.clubId))
    .sort((a, b) => popularity(b) - popularity(a))[0];
  if (newPick) items.push({ event: newPick, reason: 'Try something new', kind: 'new' });

  return { items, hiddenByClash };
}
