/**
 * store.js
 * All user state, kept in the browser (there is no backend).
 *
 * Shared state lives in localStorage, so the student tab and the organiser
 * tab of the demo see the same RSVPs, edits and check-ins. The browser fires
 * a `storage` event in the *other* tab when a key changes; app.js listens to
 * it and re-renders (two-tab sync).
 *
 * The role (Student or Club executive) and the executive's club are kept in
 * sessionStorage instead, which is separate for every tab. That lets one tab
 * be the student and another tab be the organiser at the same time.
 *
 * Every read and write is wrapped in try/catch: storage can be full, blocked
 * (some private browsing modes) or hold corrupted JSON. In that case we fall
 * back to an in-memory copy so the app keeps working for the session.
 */

const PREFIX = 'cc.';

export const KEYS = {
  profile: 'profile',        // { onboarded, skipped, interests[], busy[], studentId, name }
  rsvps: 'rsvps',            // [eventId]
  saved: 'saved',            // [eventId]
  follows: 'follows',        // [clubId]
  checkins: 'checkins',      // { eventId: ISO time checked in }
  customEvents: 'customEvents', // [event] created by organisers
  edits: 'edits',            // { eventId: { changes: {...}, notes: [...], updatedAt } }
  dismissed: 'dismissed',    // { iosHint: true, ... }
  drafts: 'drafts',          // { clubId: form values } saved with "Save draft"
  migratedUid: 'migratedUid', // Firebase UID that already synced local RSVPs/follows
  tour: 'tour',              // { done: true } once the student has seen the tour
};

const memory = new Map(); // fallback when storage is unavailable

function storageGet(area, key) {
  try {
    return area.getItem(PREFIX + key);
  } catch {
    return memory.has(key) ? memory.get(key) : null;
  }
}

function storageSet(area, key, value) {
  memory.set(key, value);
  try {
    area.setItem(PREFIX + key, value);
    return true;
  } catch (err) {
    console.warn('CampusConnect: could not save to storage, keeping it in memory only.', err);
    return false;
  }
}

function safeLocal() {
  try { return window.localStorage; } catch { return null; }
}
function safeSession() {
  try { return window.sessionStorage; } catch { return null; }
}

/** Reads a JSON value from localStorage, returning `fallback` if missing or broken. */
export function get(key, fallback) {
  const area = safeLocal();
  const raw = area ? storageGet(area, key) : memory.get(key);
  if (raw == null) return structuredClone(fallback);
  try {
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

/** Writes a JSON value to localStorage and notifies listeners in this tab. */
export function set(key, value) {
  const area = safeLocal();
  const ok = area ? storageSet(area, key, JSON.stringify(value)) : (memory.set(key, JSON.stringify(value)), false);
  emit(key);
  return ok;
}

/** Reads, changes and writes a value in one step. */
export function update(key, fallback, fn) {
  const value = get(key, fallback);
  const next = fn(value) ?? value;
  set(key, next);
  return next;
}

/* -------- listeners: screens re-render when state changes in this tab -------- */

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit(key) {
  listeners.forEach((fn) => fn(key));
}

/* ------------------------------------------------------------- profile */

function newStudentId() {
  return 'STU-' + Math.random().toString(36).slice(2, 8).toUpperCase();
}

const DEFAULT_PROFILE = { onboarded: false, skipped: false, interests: [], busy: [], studentId: null, name: 'Student' };

export function getProfile() {
  const profile = { ...DEFAULT_PROFILE, ...get(KEYS.profile, DEFAULT_PROFILE) };
  if (!profile.studentId) {
    profile.studentId = newStudentId();
    set(KEYS.profile, profile);
  }
  return profile;
}

export function saveProfile(changes) {
  return set(KEYS.profile, { ...getProfile(), ...changes });
}

/* ------------------------------------------- lists of ids (RSVP, save, follow) */

export function hasId(key, id) {
  return get(key, []).includes(id);
}

/** Adds or removes an id. Returns true if the id is now in the list. */
export function toggleId(key, id, force) {
  let present = false;
  update(key, [], (list) => {
    const has = list.includes(id);
    const want = force === undefined ? !has : force;
    present = want;
    if (want && !has) return [...list, id];
    if (!want && has) return list.filter((x) => x !== id);
    return list;
  });
  return present;
}

export const isGoing = (id) => hasId(KEYS.rsvps, id);
export const isSaved = (id) => hasId(KEYS.saved, id);
export const isFollowing = (id) => hasId(KEYS.follows, id);

/* ------------------------------------------------------------ check-ins */

export function getCheckins() {
  return get(KEYS.checkins, {});
}

export function checkIn(eventId) {
  update(KEYS.checkins, {}, (all) => ({ ...all, [eventId]: all[eventId] || new Date().toISOString() }));
}

/* ------------------------------------------- role (per tab, sessionStorage) */

export function getRole() {
  const area = safeSession();
  return (area && storageGet(area, 'role')) || memory.get('role') || 'student';
}

export function setRole(role) {
  const area = safeSession();
  if (area) storageSet(area, 'role', role); else memory.set('role', role);
  emit('role');
}

export function getExecClubId() {
  const area = safeSession();
  return (area && storageGet(area, 'execClub')) || memory.get('execClub') || 'tech';
}

export function setExecClubId(clubId) {
  const area = safeSession();
  if (area) storageSet(area, 'execClub', clubId); else memory.set('execClub', clubId);
  emit('role');
}

/* ------------------------------------------- Firebase exec auth state */

let execAuth = { configured: false, signedIn: false, email: '', uid: '', allowedClubs: [] };

export function getExecAuth() {
  return execAuth;
}

export function setExecAuth(next) {
  execAuth = { ...execAuth, ...next };
  emit('auth');
}

export function isDemoMode() {
  try {
    return typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
  } catch {
    return false;
  }
}

export function canUseExec() {
  return !execAuth.configured || isDemoMode() || (execAuth.signedIn && execAuth.allowedClubs.length > 0);
}

/* ---------------------------------------------------------------- misc */

export function isDismissed(name) {
  return Boolean(get(KEYS.dismissed, {})[name]);
}

export function dismiss(name) {
  update(KEYS.dismissed, {}, (d) => ({ ...d, [name]: true }));
}

/** Clears all CampusConnect data (used by "Reset demo data" on Profile). */
export function resetAll() {
  const area = safeLocal();
  try {
    Object.values(KEYS).forEach((k) => area && area.removeItem(PREFIX + k));
  } catch { /* ignore */ }
  memory.clear();
  emit('*');
}

/** Turns a raw storage event key ("cc.rsvps") into our key name ("rsvps"), or null. */
export function keyFromStorageEvent(e) {
  if (e.key === null) return '*'; // localStorage.clear() in another tab
  return e.key && e.key.startsWith(PREFIX) ? e.key.slice(PREFIX.length) : null;
}
