/**
 * pwa.js
 * Progressive Web App features that run outside any one screen:
 *   - registers the service worker (offline support)
 *   - loads a new version as soon as it is installed (or offers a reload
 *     on screens with a form)
 *   - keeps the Android/desktop install prompt so Profile can offer "Install app"
 *   - shows the iPhone install hint ("tap Share, then Add to Home Screen"),
 *     because iOS Safari has no install prompt of its own
 *   - shows the offline banner
 */
import * as store from './store.js';
import { toast } from './components/toast.js';
import { icons } from './components/icons.js';

let deferredPrompt = null;
const installListeners = new Set();

/** True when the app is running as an installed app rather than in a browser tab. */
export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIOS() {
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Safari on iOS (not Chrome, Firefox or an in-app browser on iOS). */
function isIOSSafari() {
  const ua = navigator.userAgent || '';
  return isIOS() && /safari/i.test(ua) && !/crios|fxios|edgios|opios|fbav|instagram|line\//i.test(ua);
}

export function canPromptInstall() {
  return Boolean(deferredPrompt);
}

export function onInstallAvailabilityChange(fn) {
  installListeners.add(fn);
  return () => installListeners.delete(fn);
}

export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  installListeners.forEach((fn) => fn());
  return outcome === 'accepted';
}

/** Screens where an automatic reload could lose what the user has typed. */
const FORM_ROUTES = new Set(['create', 'edit', 'setup']);

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  });

  // A new service worker took over (after the cache version was bumped).
  // The page is still running the old files, so reload it straight away,
  // except on screens with a form that may be half filled in (create, edit,
  // set-up): there, offer the reload instead so nothing typed is lost.
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    if (!FORM_ROUTES.has(document.body.dataset.route)) {
      reloading = true;
      location.reload();
      return;
    }
    toast('A new version of CampusConnect is ready.', {
      type: 'info',
      action: 'Reload',
      onAction: () => { reloading = true; location.reload(); },
      duration: 15000,
    });
  });
}

export function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep it, and let the user choose when (Profile > Install app)
    deferredPrompt = e;
    installListeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installListeners.forEach((fn) => fn());
    toast('CampusConnect was added to your home screen.');
  });
}

/** Dismissible banner for iPhone users browsing in Safari. */
export function showIOSInstallHint() {
  const hint = document.getElementById('install-hint');
  if (!hint || !isIOSSafari() || isStandalone() || store.isDismissed('iosHint')) return;
  hint.innerHTML = `
    <span class="banner__icon">${icons.download}</span>
    <p><strong>Install:</strong> tap Share, then Add to Home Screen.</p>
    <button type="button" class="icon-btn" aria-label="Dismiss install hint">${icons.close}</button>`;
  hint.hidden = false;
  hint.querySelector('button').addEventListener('click', () => {
    hint.hidden = true;
    store.dismiss('iosHint');
  });
}

/** Shows a banner while the device is offline. Saved data stays usable. */
export function setupOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  if (!banner) return;
  banner.innerHTML = `<span class="banner__icon">${icons.offline}</span>
    <p>You are offline. Saved events and your check-in codes still work; changes are kept on this phone.</p>`;
  const update = () => {
    const offline = !navigator.onLine;
    banner.hidden = !offline;
    document.body.classList.toggle('is-offline', offline);
  };
  window.addEventListener('online', () => { update(); toast('Back online.', { type: 'info' }); });
  window.addEventListener('offline', update);
  update();
}
