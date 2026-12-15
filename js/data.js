/**
 * data.js
 * Loads clubs and events from Firestore (when configured) or sample-data.json
 * (local mode / Node tests), and keeps localStorage in sync so:
 *   - student interests, class timetable, saved events, check-ins and drafts
 *     always remain in localStorage
 *   - organiser updates produce the "Updated: venue changed to X" notice
 *   - RSVPs and follows sync across devices when Firebase is connected
 */
import * as store from './store.js';
import { KEYS } from './store.js';
import { formatDate, formatTimeRange, eventEnd, now } from './utils.js';
import { isFirebaseConfigured } from './firebase-config.js';

let base = { clubs: [], events: [] };
let remoteActive = false;
let unsubRemote = null;
let unsubFollows = null;
let fbMod = null;
const remoteListeners = new Set();

export function isRemoteActive() {
  return remoteActive;
}

/** Subscribes to live Firestore changes (clubs, events, follows). */
export function onRemoteUpdate(fn) {
  remoteListeners.add(fn);
  return () => remoteListeners.delete(fn);
}

function notifyRemote(kind) {
  remoteListeners.forEach((fn) => fn(kind));
}

async function getFirebaseModule() {
  if (!fbMod) fbMod = await import('./firebase.js');
  return fbMod;
}

/** Syncs exec auth metadata in store from the current Firebase user. */
export async function syncAuthState() {
  if (!isFirebaseConfigured()) {
    store.setExecAuth({ configured: false, signedIn: false, email: '', uid: '', allowedClubs: [] });
    return store.getExecAuth();
  }
  const fb = await getFirebaseModule();
  const user = fb.getCurrentUser();
  if (user && !user.isAnonymous) {
    const allowedClubs = await fb.getExecClubs(user.uid);
    store.setExecAuth({
      configured: true,
      signedIn: true,
      email: user.email || '',
      uid: user.uid,
      allowedClubs,
    });
    if (allowedClubs.length && !allowedClubs.includes(store.getExecClubId())) {
      store.setExecClubId(allowedClubs[0]);
    }
  } else {
    store.setExecAuth({
      configured: true,
      signedIn: false,
      email: '',
      uid: user?.uid || '',
      allowedClubs: [],
    });
    if (!store.isDemoMode() && store.getRole() === 'exec') {
      store.setRole('student');
    }
  }
  return store.getExecAuth();
}

/**
 * Loads clubs and events.
 * When firebaseConfig is filled in, connects to Firebase Auth + Firestore
 * (with persistentLocalCache for offline support). Otherwise loads sample-data.json.
 */
export async function loadData() {
  if (isFirebaseConfigured()) {
    const fb = await getFirebaseModule();
    const { user } = await fb.initFirebase();
    await syncAuthState();

    const [clubs, events] = await Promise.all([fb.fetchClubs(), fb.fetchEvents()]);
    const hasSeededData = clubs.length > 0 || events.length > 0;

    if (hasSeededData) {
      remoteActive = true;
      base = { clubs, events };

      // One-time migration: push any pre-existing localStorage RSVPs/follows to this UID
      // so existing local state shows up in Firestore too.
      const eventIds = new Set(events.map((e) => e.id));
      const [remoteRsvps, remoteFollows] = await Promise.all([
        fb.fetchUserRsvps(events.map((e) => e.id), user.uid),
        fb.fetchUserFollows(user.uid),
      ]);

      const localRsvps = store.get(KEYS.rsvps, []);
      const localFollows = store.get(KEYS.follows, []);
      const migratedUid = store.get(KEYS.migratedUid, null);
      const profile = store.getProfile();

      if (migratedUid !== user.uid) {
        const missingRsvps = localRsvps.filter((id) => eventIds.has(id) && !remoteRsvps.includes(id));
        const missingFollows = localFollows.filter((id) => !remoteFollows.includes(id));
        await Promise.all([
          ...missingRsvps.map((id) => fb.setRsvp(id, true, profile.studentId).catch(() => null)),
          ...missingFollows.map((id) => fb.setFollow(id, true).catch(() => null)),
        ]);
        store.set(KEYS.migratedUid, user.uid);
        const mergedRsvps = [...new Set([...remoteRsvps, ...missingRsvps])];
        const mergedFollows = [...new Set([...remoteFollows, ...missingFollows])];
        store.set(KEYS.rsvps, mergedRsvps);
        store.set(KEYS.follows, mergedFollows);
      } else {
        store.set(KEYS.rsvps, remoteRsvps);
        store.set(KEYS.follows, remoteFollows);
      }

      if (unsubRemote) unsubRemote();
      unsubRemote = fb.watchCollections({
        onClubs: (nextClubs) => { base.clubs = nextClubs; notifyRemote('clubs'); },
        onEvents: (nextEvents) => { base.events = nextEvents; notifyRemote('events'); },
        onError: (err) => console.warn('Firestore listener error:', err),
      });

      if (unsubFollows) unsubFollows();
      unsubFollows = fb.watchUserFollows(
        user.uid,
        (nextFollows) => {
          if (JSON.stringify(nextFollows) !== JSON.stringify(store.get(KEYS.follows, []))) {
            store.set(KEYS.follows, nextFollows);
            notifyRemote('follows');
          }
        },
        (err) => console.warn('Follows listener error:', err),
      );
      return base;
    }
    // Config is present, but collections are empty (before seeding): fall back to sample-data.json.
  }

  remoteActive = false;
  const res = await fetch('sample-data.json');
  if (!res.ok) throw new Error(`sample-data.json returned ${res.status}`);
  const json = await res.json();
  base = { clubs: json.clubs || [], events: json.events || [] };
  return base;
}

/** Test helper: lets Node tests inject data without fetch. */
export function setData(data) {
  remoteActive = false;
  base = { clubs: data.clubs || [], events: data.events || [] };
}

/* --------------------------------------------------------------- clubs */

export function getClubs() {
  return [...base.clubs].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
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
  // Firestore stores total rsvpCount on the event; local mode stores base rsvps + local RSVP.
  ev.going = raw.rsvpCount !== undefined
    ? Number(raw.rsvpCount) || 0
    : (raw.rsvps || 0) + (ev.isGoing ? 1 : 0);
  ev.spotsLeft = ev.capacity ? Math.max(0, ev.capacity - ev.going) : null;
  ev.isFull = ev.capacity ? ev.going >= ev.capacity : false;
  ev.isPast = eventEnd(ev) < now();

  if (raw.update || raw.updatedAt) {
    const notes = raw.update?.notes || raw.updateNotes || [];
    const msg = raw.update?.message ?? raw.updateMessage ?? '';
    const updatedAt = raw.update?.updatedAt ?? raw.updatedAt ?? '';
    ev.update = (notes.length || msg)
      ? { notes, message: msg, updatedAt }
      : null;
  } else {
    const notes = edit ? describeChanges(raw, ev) : [];
    ev.update = edit && (notes.length || edit.message)
      ? { notes, message: edit.message || '', updatedAt: edit.updatedAt }
      : null;
  }
  return ev;
}

/** Every event (Firestore or sample data + local customEvents), merged with edits. */
export function getEvents() {
  if (remoteActive) {
    return base.events.map((raw) => enrich(raw, {}));
  }
  const custom = store.get(KEYS.customEvents, []);
  const edits = store.get(KEYS.edits, {});
  return [...base.events, ...custom].map((raw) => enrich(raw, edits));
}

export function getEvent(id) {
  return getEvents().find((e) => e.id === id) || null;
}

/** The raw record (before edits), used when an executive edits an event. */
export function getRawEvent(id) {
  if (remoteActive) {
    return base.events.find((e) => e.id === id) || null;
  }
  const custom = store.get(KEYS.customEvents, []);
  return [...base.events, ...custom].find((e) => e.id === id) || null;
}

export function getClubEvents(clubId) {
  return getEvents().filter((e) => e.clubId === clubId);
}

/** Saves a new organiser-created event and returns it. */
export async function publishEvent(fields, clubId) {
  if (remoteActive) {
    const fb = await getFirebaseModule();
    const ev = await fb.createEvent(fields, clubId);
    if (!base.events.some((e) => e.id === ev.id)) {
      base.events = [...base.events, ev];
    }
    return ev;
  }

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
export async function editEvent(id, fields, message = '') {
  const raw = getRawEvent(id);
  if (!raw) return [];

  if (remoteActive) {
    const fb = await getFirebaseModule();
    const newNotes = describeChanges(raw, { ...raw, ...fields });
    const prevNotes = raw.update?.notes || raw.updateNotes || [];
    const notes = newNotes.length ? newNotes : prevNotes;
    const payload = await fb.updateEvent(id, fields, message, notes);
    base.events = base.events.map((e) => (e.id === id ? { ...e, ...payload } : e));
    return newNotes;
  }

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
