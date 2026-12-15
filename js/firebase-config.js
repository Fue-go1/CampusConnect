/**
 * firebase-config.js
 * Public Firebase web app configuration.
 * Values come from the firebaseConfig in the
 * Firebase Console (Project settings > Your apps > Web app).
 * Security relies on firestore.rules, not on keeping this config secret.
 * When empty, CampusConnect runs in local mode (sample-data.json + localStorage).
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyD25dcc2d-NcL4Uc2zSacTG7Q--sVfseO8',
  authDomain: 'campusconnect-ad14b.firebaseapp.com',
  projectId: 'campusconnect-ad14b',
  storageBucket: 'campusconnect-ad14b.firebasestorage.app',
  messagingSenderId: '1076622508934',
  appId: '1:1076622508934:web:02ae59fb9abb0af9cd6207',
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig
    && firebaseConfig.apiKey
    && firebaseConfig.projectId
    && firebaseConfig.appId,
  );
}
