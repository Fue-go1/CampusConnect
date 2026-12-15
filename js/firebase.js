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
            const cred = await authMod.signInAnonymously(auth);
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
  const { signOut, signInAnonymously } = sdk.authMod;
  await signOut(auth);
  const cred = await signInAnonymously(auth);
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
