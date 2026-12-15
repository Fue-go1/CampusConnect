/**
 * firebase.js
 * Modular Firebase JS SDK (v13.5.1 via official gstatic CDN, no build step).
 * Dynamically imported in the browser only when firebaseConfig is filled in,
 * so Node logic tests (tools/test-logic.mjs) and local-only mode never break.
 *
 * Uses initializeFirestore with persistentLocalCache + persistentMultipleTabManager
 * for offline resilience across multiple tabs.
 */
import { firebaseConfig, isFirebaseConfigured } from './firebase-config.js';

export const FIREBASE_SDK_VERSION = '13.5.1';
const SDK_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let sdk = null;
let app = null;
let auth = null;
let db = null;
let initPromise = null;
let currentUser = null;
const authListeners = new Set();

export { isFirebaseConfigured };

/** Removes undefined values because Firestore rejects undefined properties. */
function cleanData(obj) {
  const out = {};
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

/**
 * Starts an anonymous visitor session. Signing out triggers this from two
 * places, so both share one request; two would create two visitors, and an
 * RSVP could be sent with the wrong one's ID.
 */
let visitorSignIn = null;
function signInVisitor() {
  visitorSignIn ??= sdk.authMod.signInAnonymously(auth).finally(() => { visitorSignIn = null; });
  return visitorSignIn;
}

/** Loads the pinned gstatic modules and initializes App, Auth and Firestore once. */
export async function initFirebase() {
  if (!isFirebaseConfigured()) return null;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${SDK_BASE}/firebase-app.js`),
      import(`${SDK_BASE}/firebase-auth.js`),
      import(`${SDK_BASE}/firebase-firestore.js`),
    ]);
    sdk = { appMod, authMod, fsMod };
    app = appMod.initializeApp(firebaseConfig);
    auth = authMod.getAuth(app);
    db = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({
        tabManager: fsMod.persistentMultipleTabManager(),
      }),
    });

    await new Promise((resolve, reject) => {
      let settled = false;
      authMod.onAuthStateChanged(auth, async (user) => {
        if (!user) {
          try {
            const cred = await signInVisitor();
            currentUser = cred.user;
          } catch (err) {
            if (!settled) { settled = true; reject(err); }
            return;
          }
        } else {
          currentUser = user;
        }
        authListeners.forEach((fn) => fn(currentUser));
        if (!settled) { settled = true; resolve(); }
      }, (err) => {
        if (!settled) { settled = true; reject(err); }
      });
    });

    return { app, auth, db, user: currentUser };
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export function getCurrentUser() {
  return currentUser;
}

export function isExecUser() {
  return Boolean(currentUser && !currentUser.isAnonymous);
}

export function onAuthChange(fn) {
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

/** Reads clubExecs/{uid} and returns the list of club IDs the user may manage. */
export async function getExecClubs(uid = currentUser?.uid) {
  if (!db || !uid) return [];
  const { doc, getDoc } = sdk.fsMod;
  const snap = await getDoc(doc(db, 'clubExecs', uid));
  if (!snap.exists()) return [];
  const data = snap.data();
  return Array.isArray(data?.clubs) ? data.clubs.filter((c) => typeof c === 'string') : [];
}

/** Signs a club executive in with Email/Password and returns { user, clubs }. */
export async function signInExec(email, password) {
  await initFirebase();
  const { signInWithEmailAndPassword } = sdk.authMod;
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  currentUser = cred.user;
  const clubs = await getExecClubs(cred.user.uid);
  return { user: cred.user, clubs };
}

/** Signs out of the exec account and returns to an anonymous visitor session. */
export async function signOutExec() {
  if (!auth) return null;
  await sdk.authMod.signOut(auth);
  const cred = await signInVisitor();
  currentUser = cred.user;
  return cred.user;
}

/* ----------------------------------------------------- clubs & events */

export async function fetchClubs() {
  await initFirebase();
  const { collection, getDocs } = sdk.fsMod;
  const snap = await getDocs(collection(db, 'clubs'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function fetchEvents() {
  await initFirebase();
  const { collection, getDocs } = sdk.fsMod;
  const snap = await getDocs(collection(db, 'events'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Subscribes to live Firestore updates on clubs and events. Returns an unsubscribe fn. */
export function watchCollections({ onClubs, onEvents, onError }) {
  if (!db) return () => {};
  const { collection, onSnapshot } = sdk.fsMod;
  const unsubClubs = onSnapshot(
    collection(db, 'clubs'),
    (snap) => onClubs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
  const unsubEvents = onSnapshot(
    collection(db, 'events'),
    (snap) => onEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError,
  );
  return () => { unsubClubs(); unsubEvents(); };
}

/* ----------------------------------------------------- user RSVPs & follows */

export async function fetchUserRsvps(eventIds, uid = currentUser?.uid) {
  if (!db || !uid || !eventIds.length) return [];
  const { doc, getDoc } = sdk.fsMod;
  const checks = await Promise.all(eventIds.map(async (id) => {
    try {
      const snap = await getDoc(doc(db, 'events', id, 'rsvps', uid));
      return snap.exists() ? id : null;
    } catch {
      return null;
    }
  }));
  return checks.filter(Boolean);
}

export async function fetchUserFollows(uid = currentUser?.uid) {
  if (!db || !uid) return [];
  const { collection, getDocs } = sdk.fsMod;
  const snap = await getDocs(collection(db, 'users', uid, 'follows'));
  return snap.docs.map((d) => d.id);
}

export function watchUserFollows(uid, onFollows, onError) {
  if (!db || !uid) return () => {};
  const { collection, onSnapshot } = sdk.fsMod;
  return onSnapshot(
    collection(db, 'users', uid, 'follows'),
    (snap) => onFollows(snap.docs.map((d) => d.id)),
    onError,
  );
}

/** Atomically adds or removes the user's RSVP doc and updates rsvpCount by +/-1. */
export async function setRsvp(eventId, going, studentId) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const { doc, runTransaction, serverTimestamp } = sdk.fsMod;
  const eventRef = doc(db, 'events', eventId);
  const rsvpRef = doc(db, 'events', eventId, 'rsvps', uid);

  return runTransaction(db, async (tx) => {
    const [evSnap, rsvpSnap] = await Promise.all([tx.get(eventRef), tx.get(rsvpRef)]);
    if (!evSnap.exists()) throw new Error('Event not found.');
    const evData = evSnap.data();
    const currentCount = Number(evData.rsvpCount ?? evData.rsvps ?? 0);

    if (going) {
      if (rsvpSnap.exists()) return currentCount;
      if (evData.capacity && currentCount >= evData.capacity) {
        throw new Error('This event is full.');
      }
      const nextCount = currentCount + 1;
      const rsvpDoc = { uid, eventId, createdAt: serverTimestamp() };
      if (studentId) rsvpDoc.studentId = String(studentId).slice(0, 40);
      tx.set(rsvpRef, rsvpDoc);
      tx.update(eventRef, { rsvpCount: nextCount });
      return nextCount;
    }

    if (!rsvpSnap.exists()) return currentCount;
    const nextCount = Math.max(0, currentCount - 1);
    tx.delete(rsvpRef);
    tx.update(eventRef, { rsvpCount: nextCount });
    return nextCount;
  });
}

export async function setFollow(clubId, following) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const { doc, setDoc, deleteDoc, serverTimestamp } = sdk.fsMod;
  const ref = doc(db, 'users', uid, 'follows', clubId);
  if (following) {
    await setDoc(ref, { clubId, createdAt: serverTimestamp() });
  } else {
    await deleteDoc(ref);
  }
}

/* ------------------------------------------------------------ check-ins */

/** The student's RSVP for an event (executives of the event's club only), or null. */
export async function getRsvpRecord(eventId, uid) {
  await initFirebase();
  const { doc, getDoc } = sdk.fsMod;
  const snap = await getDoc(doc(db, 'events', eventId, 'rsvps', uid));
  return snap.exists() ? snap.data() : null;
}

/** When the student was checked in (ISO string), or null. */
export async function getCheckin(eventId, uid) {
  await initFirebase();
  const { doc, getDoc } = sdk.fsMod;
  const snap = await getDoc(doc(db, 'events', eventId, 'checkins', uid));
  return snap.exists() ? toIso(snap.data().checkedInAt) : null;
}

/** Executive: checks a student in (on = true) or removes the check-in. */
export async function setCheckin(eventId, uid, studentId, on) {
  await initFirebase();
  const { doc, setDoc, deleteDoc, serverTimestamp } = sdk.fsMod;
  const ref = doc(db, 'events', eventId, 'checkins', uid);
  if (!on) return deleteDoc(ref);
  const data = { uid, checkedInAt: serverTimestamp(), by: currentUser.uid };
  if (studentId) data.studentId = String(studentId).slice(0, 40);
  return setDoc(ref, data);
}

/** Executive: live list of who RSVP'd and who is checked in. callback({ rsvps: [{ uid, studentId }], checkins: { uid: ISO } }). */
export function watchAttendance(eventId, callback, onError) {
  if (!db) return () => {};
  const { collection, onSnapshot } = sdk.fsMod;
  const state = { rsvps: null, checkins: null };
  const send = () => { if (state.rsvps && state.checkins) callback({ ...state }); };
  const a = onSnapshot(collection(db, 'events', eventId, 'rsvps'), (snap) => {
    state.rsvps = snap.docs.map((d) => ({ uid: d.id, studentId: d.data().studentId || '' }));
    send();
  }, onError);
  const b = onSnapshot(collection(db, 'events', eventId, 'checkins'), (snap) => {
    state.checkins = Object.fromEntries(snap.docs.map((d) => [d.id, toIso(d.data().checkedInAt)]));
    send();
  }, onError);
  return () => { a(); b(); };
}

/** Student: listens to their own check-in for one event. callback(ISO string or null). */
export function watchMyCheckin(eventId, uid, callback, onError) {
  if (!db || !uid) return () => {};
  const { doc, onSnapshot } = sdk.fsMod;
  return onSnapshot(doc(db, 'events', eventId, 'checkins', uid),
    (snap) => callback(snap.exists() ? toIso(snap.data().checkedInAt) : null), onError);
}

// A server time is null in the moment before the server confirms it.
function toIso(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  return typeof value === 'string' ? value : new Date().toISOString();
}

/* ----------------------------------------------------- exec event writes */

export async function createEvent(fields, clubId) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid || currentUser.isAnonymous) throw new Error('Sign in as a club executive first.');
  const { doc, setDoc } = sdk.fsMod;
  const id = 'c' + Date.now().toString(36);
  const payload = cleanData({
    ...fields,
    clubId,
    rsvpCount: 0,
    createdBy: uid,
    createdAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'events', id), payload);
  return { id, ...payload };
}

export async function updateEvent(eventId, fields, message, notes = []) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid || currentUser.isAnonymous) throw new Error('Sign in as a club executive first.');
  const { doc, updateDoc } = sdk.fsMod;

  const trimmedMsg = (message || '').trim();
  const nowIso = new Date().toISOString();
  const updateObj = (notes.length || trimmedMsg)
    ? { notes, message: trimmedMsg, updatedAt: nowIso }
    : null;
  const payload = cleanData({
    ...fields,
    updatedBy: uid,
    updatedAt: nowIso,
    updateMessage: trimmedMsg,
    updateNotes: notes,
    update: updateObj,
  });
  await updateDoc(doc(db, 'events', eventId), payload);
  return payload;
}

/* ----------------------------------------------------- uploaded posters */

/*
 * Uploaded pictures are kept in their own collection (posters/{posterId}), so
 * the event list stays small. The event stores "uploads/{posterId}". A poster
 * is never changed: a new picture gets a new id and the old one is deleted.
 */

/** Saves a prepared poster Blob for a club and returns its id. */
export async function uploadPoster(blob, clubId) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid || currentUser.isAnonymous) throw new Error('Sign in as a club executive first.');
  const { collection, doc, setDoc, Bytes } = sdk.fsMod;
  const ref = doc(collection(db, 'posters'));
  await setDoc(ref, {
    clubId,
    type: blob.type,
    image: Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())),
    createdBy: uid,
    createdAt: new Date().toISOString(),
  });
  return ref.id;
}

/** Reads an uploaded poster as a Blob, or null if it no longer exists. */
export async function fetchPoster(posterId) {
  await initFirebase();
  const { doc, getDoc } = sdk.fsMod;
  const snap = await getDoc(doc(db, 'posters', posterId));
  if (!snap.exists()) return null;
  const { image, type } = snap.data();
  return new Blob([image.toUint8Array()], { type });
}

export async function deletePoster(posterId) {
  await initFirebase();
  const { doc, deleteDoc } = sdk.fsMod;
  await deleteDoc(doc(db, 'posters', posterId));
}

/* ----------------------------------------------------- seeding */

/**
 * Seeds sample-data.json into empty clubs and events collections.
 * Requires an authenticated executive listed in clubExecs/{uid}.
 */
export async function seedSampleData(sampleData) {
  await initFirebase();
  const uid = currentUser?.uid;
  if (!uid || currentUser.isAnonymous) {
    throw new Error('Sign in as a club executive first.');
  }
  const execClubs = await getExecClubs(uid);
  if (!execClubs.length) {
    throw new Error(`Your UID (${uid}) is not listed in clubExecs.`);
  }

  const { collection, doc, getDoc, getDocs, writeBatch } = sdk.fsMod;
  const [clubsSnap, eventsSnap, seededSnap] = await Promise.all([
    getDocs(collection(db, 'clubs')),
    getDocs(collection(db, 'events')),
    getDoc(doc(db, 'meta', 'seeded')),
  ]);
  if (!clubsSnap.empty || !eventsSnap.empty || seededSnap.exists()) {
    return { skipped: true, clubs: clubsSnap.size, events: eventsSnap.size };
  }

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();

  (sampleData.clubs || []).forEach((club) => {
    const { id, ...rest } = club;
    batch.set(doc(db, 'clubs', id), cleanData({
      ...rest,
      createdBy: uid,
      createdAt: nowIso,
    }));
  });

  (sampleData.events || []).forEach((ev) => {
    const { id, rsvps, ...rest } = ev;
    batch.set(doc(db, 'events', id), cleanData({
      ...rest,
      rsvpCount: Number(rsvps || 0),
      createdBy: uid,
      createdAt: nowIso,
    }));
  });

  batch.set(doc(db, 'meta', 'seeded'), {
    seeded: true,
    seededBy: uid,
    seededAt: nowIso,
    clubsCount: (sampleData.clubs || []).length,
    eventsCount: (sampleData.events || []).length,
  });

  await batch.commit();
  return {
    skipped: false,
    clubs: (sampleData.clubs || []).length,
    events: (sampleData.events || []).length,
  };
}
