/**
 * data.js
 * Loads clubs and events from sample-data.json and combines them with what is
 * stored on this device:
 *   - events created by club executives (customEvents)
 *   - edits sent by executives (edits), which also produce the
 *     "Updated: venue changed to X" notice students see
 *   - the student's own RSVP, which adds one to the "going" count
 *
 * Screens never read sample-data.json directly; they call getEvents(),
 * getEvent(id), getClubs() and getClub(id) so they always see merged data.
 */
import * as store from './store.js';
import { KEYS } from './store.js';
import { formatDate, formatTimeRange, eventEnd, now } from './utils.js';

let base = { clubs: [], events: [] };

/**
 * Fetches sample-data.json. The service worker answers this request
 * network-first, so offline the cached copy is used.
 * Throws if the file cannot be loaded at all; app.js shows a retry screen.
 */
export async function loadData() {
  const res = await fetch('sample-data.json');
  if (!res.ok) throw new Error(`sample-data.json returned ${res.status}`);
  const json = await res.json();
  base = { clubs: json.clubs || [], events: json.events || [] };
  return base;
}

/** Test helper: lets Node tests inject data without fetch. */
export function setData(data) {
  base = { clubs: data.clubs || [], events: data.events || [] };
}

/* --------------------------------------------------------------- clubs */

export function getClubs() {
  return base.clubs;
}

export function getClub(id) {
  return base.clubs.find((c) => c.id === id) || null;
}

/* -------------------------------------------------------------- events */

/**
 * Only date, time and venue changes are announced to students, because
 * those are the changes that make someone turn up at the wrong place or time.
 * Describes what changed between the original event and its edited version,
 * e.g. ["venue changed to Room 105", "time changed to 5:00 PM to 6:30 PM"].
 */
function describeChanges(original, edited) {
  const notes = [];
  if (original.venue !== edited.venue) notes.push(`venue changed to ${edited.venue}`);
  if (original.date !== edited.date) notes.push(`date changed to ${formatDate(edited.date)}`);
  if (original.start !== edited.start || original.end !== edited.end) {
    notes.push(`time changed to ${formatTimeRange(edited)}`);
  }
  return notes;
}

/** Builds the full event object a screen needs from a raw event record. */
function enrich(raw, edits) {
  const edit = edits[raw.id];
  const ev = { ...raw, ...(edit ? edit.changes : {}) };
  ev.club = getClub(ev.clubId);
  ev.category = (ev.tags && ev.tags[0]) || 'Arts';
  ev.isGoing = store.isGoing(ev.id);
  ev.isSaved = store.isSaved(ev.id);
  // Base RSVP count from the data file is "other students"; add this student.
  ev.going = (raw.rsvps || 0) + (ev.isGoing ? 1 : 0);
  ev.spotsLeft = ev.capacity ? Math.max(0, ev.capacity - ev.going) : null;
  ev.isFull = ev.capacity ? ev.going >= ev.capacity : false;
  ev.isPast = eventEnd(ev) < now();

  const notes = edit ? describeChanges(raw, ev) : [];
  ev.update = edit && (notes.length || edit.message)
    ? { notes, message: edit.message || '', updatedAt: edit.updatedAt }
    : null;
  return ev;
}

/** Every event (sample data + organiser-created), merged with edits. */
export function getEvents() {
  const custom = store.get(KEYS.customEvents, []);
  const edits = store.get(KEYS.edits, {});
  return [...base.events, ...custom].map((raw) => enrich(raw, edits));
}

export function getEvent(id) {
  return getEvents().find((e) => e.id === id) || null;
}

/** The raw record (before edits), used when an executive edits an event. */
export function getRawEvent(id) {
  const custom = store.get(KEYS.customEvents, []);
  return [...base.events, ...custom].find((e) => e.id === id) || null;
}

export function getClubEvents(clubId) {
  return getEvents().filter((e) => e.clubId === clubId);
}

/** Saves a new organiser-created event and returns it. */
export function publishEvent(fields, clubId) {
  const ev = {
    id: 'c' + Date.now().toString(36),
    clubId,
    rsvps: 0,
    createdAt: new Date().toISOString(),
    ...fields,
  };
  store.update(KEYS.customEvents, [], (list) => [...list, ev]);
  return ev;
}

/**
 * Applies an executive's edit. Changes are stored on top of the original
 * record so we can always tell students exactly what changed.
 * Returns the list of change notes (empty if nothing students need to know).
 */
export function editEvent(id, fields, message = '') {
  const raw = getRawEvent(id);
  if (!raw) return [];
  const changes = {};
  Object.keys(fields).forEach((k) => {
    if (JSON.stringify(fields[k]) !== JSON.stringify(raw[k])) changes[k] = fields[k];
  });
  store.update(KEYS.edits, {}, (all) => ({
    ...all,
    [id]: { changes, message: message.trim(), updatedAt: new Date().toISOString() },
  }));
  const notes = describeChanges(raw, { ...raw, ...changes });
  return notes;
}

/** "Updated: venue changed to Room 105; time changed to ..." */
export function updateText(ev) {
  if (!ev.update) return '';
  const parts = [];
  if (ev.update.notes.length) parts.push(`Updated: ${ev.update.notes.join('; ')}.`);
  if (ev.update.message) parts.push(`Message from the organiser: “${ev.update.message}”`);
  return parts.join(' ');
}
