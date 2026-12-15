/**
 * firebase-config.js
 * Public Firebase web app configuration.
 * Replace the empty strings below with the firebaseConfig from your
 * Firebase Console (Project settings > Your apps > Web app).
 * Security relies on firestore.rules, not on keeping this config secret.
 * When empty, CampusConnect runs in local mode (sample-data.json + localStorage).
 */
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig
    && firebaseConfig.apiKey
    && firebaseConfig.projectId
    && firebaseConfig.appId,
  );
}
