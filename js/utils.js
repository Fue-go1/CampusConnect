/**
 * utils.js
 * Small shared helpers: HTML escaping, date and time formatting, category
 * colours and stamp images. No DOM state lives here, so these functions can
 * also be imported in Node for testing.
 */

/** The eight interest categories, in the order shown on the set-up screen. */
export const CATEGORIES = [
  'Tech', 'Career', 'Music', 'Sports', 'Faith', 'Arts', 'Entrepreneurship', 'Academic talks',
];

/**
 * One colour per category for event blocks and stamps. Every colour has at
 * least 4.5:1 contrast with white text (WCAG AA). Colour is never the only
 * cue: the category name is always printed next to it.
 * Keep in sync with tools/make_pixel_assets.py.
 */
export const CATEGORY_COLORS = {
  'Tech': '#2B59C3',
  'Career': '#0F7B6C',
  'Music': '#7A3FB0',
  'Sports': '#B93A0B',
  'Faith': '#8A5A00',
  'Arts': '#A3305C',
  'Entrepreneurship': '#3F6212',
  'Academic talks': '#1F4E5F',
};

/** Turns a category name into a file/CSS-safe slug: "Academic talks" -> "academic-talks". */
export function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function categoryColor(category) {
  return CATEGORY_COLORS[category] || '#1F1927';
}

/** Path of the pixel-art passport stamp for a category. */
export function stampImage(category) {
  return `stamps/${slug(category || 'Arts')}.png`;
}

/** Escapes text before it is placed inside an HTML template string. */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ------------------------------------------------------------------ time */

/**
 * The current time. For testing and rehearsing the demo you can pretend it
 * is another moment by opening the app with ?now=2026-12-16T10:00 in the URL.
 */
let fixedNow = null;
try {
  const param = typeof location !== 'undefined' && new URLSearchParams(location.search).get('now');
  if (param && !Number.isNaN(Date.parse(param))) fixedNow = new Date(param);
} catch { /* not in a browser */ }

export function now() {
  return fixedNow ? new Date(fixedNow) : new Date();
}

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Parses "2026-12-14" and optional "16:30" as local time. */
export function toDate(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (timeStr || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/** Start of an event as a Date (midnight if the time is not confirmed). */
export function eventStart(ev) {
  return toDate(ev.date, ev.start);
}

/** End of an event. Without an end time we assume one hour (or end of day if no start). */
export function eventEnd(ev) {
  if (ev.start && ev.end) return toDate(ev.date, ev.end);
  if (ev.start) return new Date(eventStart(ev).getTime() + 60 * 60 * 1000);
  return addDays(toDate(ev.date), 1);
}

/** "16:30" -> "4:30 PM" */
export function formatTime(timeStr) {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-14" -> "Mon 14 Dec" */
export function formatDate(dateStr) {
  const d = toDate(dateStr);
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

/** "Today", "Tomorrow" or "Mon 14 Dec" */
export function friendlyDate(dateStr) {
  const today = startOfDay(now());
  const day = startOfDay(toDate(dateStr));
  const diff = Math.round((day - today) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return formatDate(dateStr);
}

/** Time range for display, or the event's note when the time is not set. */
export function formatTimeRange(ev) {
  if (!ev.start) return ev.timeNote || 'Time to be confirmed';
  return ev.end ? `${formatTime(ev.start)} to ${formatTime(ev.end)}` : formatTime(ev.start);
}

/** "Mon 14 Dec · 4:30 PM to 6:30 PM" */
export function formatWhen(ev) {
  return `${friendlyDate(ev.date)} · ${formatTimeRange(ev)}`;
}

/** Human description of how far away a time is: "in 2 hours", "in 3 days". */
export function relativeTime(target) {
  const mins = Math.round((target - now()) / 60000);
  if (mins <= 0) return 'now';
  if (mins < 60) return `in ${mins} minute${mins === 1 ? '' : 's'}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}

/** Today's date as "YYYY-MM-DD" in local time (used by date inputs). */
export function todayISO() {
  const d = now();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Absolute link to a screen of the app, suitable for sharing. */
export function appLink(hash) {
  if (typeof location === 'undefined') return hash;
  return `${location.origin}${location.pathname}${hash}`;
}

/** Google Maps search link for a campus venue. */
export function directionsLink(venue) {
  const q = encodeURIComponent(`${venue}, Academic City University, Accra, Ghana`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/* --------------------------------------------------------------- desktop */

/** Width at which the PC layout (sidebar, wide screens from Figma D01 to D08) starts. */
export const DESKTOP_QUERY = '(min-width: 1024px)';

/** True when the PC layout is active. */
export function isDesktop() {
  return typeof window !== 'undefined' && window.matchMedia(DESKTOP_QUERY).matches;
}

/** "The Writers Guild" -> "WG", "ACity Tech Society" -> "TS" (as in the Figma club avatars). */
export function initials(name) {
  const words = String(name).split(/\s+/).filter((w) => !/^(the|and|of|acity)$/i.test(w));
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}

/** "Good morning" / "Good afternoon" / "Good evening" for the Discover header. */
export function greeting() {
  const h = now().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-14" -> "Monday 14 December" */
export function formatLongDate(dateStr) {
  const d = toDate(dateStr);
  return `${DAY_LONG[d.getDay()]} ${d.getDate()} ${MONTH_LONG[d.getMonth()]}`;
}

/** Short weekday in capitals and day of month, for date badges: { day: "TUE", num: 15 } */
export function dateBadge(dateStr) {
  const d = toDate(dateStr);
  return { day: DAY_SHORT[d.getDay()].toUpperCase(), num: d.getDate() };
}

/** 8 -> "8 AM", 13 -> "1 PM" (timetable row labels) */
export function hourLabel(h) {
  return `${((h + 11) % 12) + 1} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Plural helper: plural(3, 'event') -> "3 events" */
export function plural(n, word, pluralWord = `${word}s`) {
  return `${n} ${n === 1 ? word : pluralWord}`;
}
