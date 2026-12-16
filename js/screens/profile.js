/**
 * profile.js — Profile and settings
 * - When Firebase is configured:
 *   - Visitors sign in anonymously (student view).
 *   - Club executives sign in with Email/Password on this screen, backed by
 *     clubExecs/{uid} in Firestore.
 * - When running locally (no firebaseConfig, or ?demo in URL):
 *   - Keeps the per-tab Student / Club executive switch and "Reset demo data".
 * - Interests, timetable and followed clubs (students).
 * - Install the app, and PC QR code to open on a phone.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getClubs, getClub, syncAuthState } from '../data.js';
import { isFirebaseConfigured } from '../firebase-config.js';
import { esc, isDesktop } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { icons } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { qrSvg } from '../components/qr.js';
import { canPromptInstall, promptInstall, onInstallAvailabilityChange, isIOS, isStandalone } from '../pwa.js';
import { AFTER_SIGN_IN } from './scan.js';
import { startTour } from '../components/tour.js';

/** Addresses that only work on this computer, so a phone cannot open them. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function phoneSection() {
  const url = `${location.origin}${location.pathname}`;
  const body = LOCAL_HOSTS.has(location.hostname)
    ? `<p class="hint">${icons.info}<span>This address (<span class="mono">${esc(location.host)}</span>) only works on this computer.
        To try the app on a phone on the same Wi-Fi, run <code>node tools/phone.mjs</code> in the project folder and scan the code it shows,
        or open the deployed site and scan the code here.</span></p>`
    : `<div class="qr-panel phone-qr">
        ${qrSvg(url, 'QR code to open CampusConnect on your phone')}
        <p class="hint">Scan with your phone's camera to open this app there.</p>
        <p class="mono phone-qr__url">${esc(url)}</p>
      </div>`;
  return `
      <section class="section" aria-labelledby="phone-title">
        <h2 class="section-title" id="phone-title">Open on your phone</h2>
        ${body}
      </section>`;
}

function authErrorText(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email or password is incorrect.';
  }
  if (code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a moment and try again.';
  if (code === 'auth/network-request-failed') return 'Could not reach Firebase. Check your connection and try again.';
  return err?.message || 'Sign-in failed. Try again.';
}

let redraw = null;

export default {
  title: 'Profile',
  // Redrawn when data changes elsewhere, except while the executive is typing
  // in the sign-in form: a redraw would clear the email and password.
  keepOnSync: true,
  onSync() {
    const form = document.querySelector('#exec-signin-form');
    if (form && (form.elements.email.value || form.elements.password.value)) return;
    redraw?.();
  },

  render(main, { refresh, navigate }) {
    redraw = refresh;
    const role = store.getRole();
    const profile = store.getProfile();
    const follows = store.get(KEYS.follows, []).map(getClub).filter(Boolean);
    const execClub = getClub(store.getExecClubId());
    const allClubs = getClubs().filter((c) => c.type !== 'department');
    const configured = isFirebaseConfigured();
    const demoMode = store.isDemoMode();
    const execAuth = store.getExecAuth();
    const allowedClubObjs = execAuth.allowedClubs.map(getClub).filter(Boolean);
    const editableClubs = configured && execAuth.signedIn && !demoMode ? allowedClubObjs : allClubs;

    let execSection = '';
    if (!configured || demoMode) {
      execSection = `
      <section class="section" aria-labelledby="role-title">
        <h2 class="section-title" id="role-title">View</h2>
        <fieldset class="segmented segmented--lg">
          <legend class="sr-only">Use CampusConnect as</legend>
          <label class="segmented__item"><input type="radio" name="role" value="student" ${role === 'student' ? 'checked' : ''}><span>Student</span></label>
          <label class="segmented__item"><input type="radio" name="role" value="exec" ${role === 'exec' ? 'checked' : ''}><span>Club executive</span></label>
        </fieldset>
        <p class="hint">This only changes this browser tab, so you can keep a student tab and an organiser tab open side by side.</p>

        ${role === 'exec' ? `
        <div class="field">
          <label for="exec-club" class="label">Your club</label>
          <select id="exec-club">
            ${allClubs.map((c) => `<option value="${esc(c.id)}" ${c.id === store.getExecClubId() ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>` : ''}
      </section>`;
    } else if (execAuth.signedIn) {
      execSection = `
      <section class="section" aria-labelledby="exec-title">
        <h2 class="section-title" id="exec-title">Club executive account</h2>
        <p class="hint">Signed in as <strong>${esc(execAuth.email)}</strong></p>
        ${allowedClubObjs.length ? `
          <fieldset class="segmented segmented--lg">
            <legend class="sr-only">Use CampusConnect as</legend>
            <label class="segmented__item"><input type="radio" name="role" value="student" ${role === 'student' ? 'checked' : ''}><span>Student</span></label>
            <label class="segmented__item"><input type="radio" name="role" value="exec" ${role === 'exec' ? 'checked' : ''}><span>Club executive</span></label>
          </fieldset>
          ${role === 'exec' && editableClubs.length > 1 ? `
          <div class="field">
            <label for="exec-club" class="label">Posting for</label>
            <select id="exec-club">
              ${editableClubs.map((c) => `<option value="${esc(c.id)}" ${c.id === store.getExecClubId() ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>` : ''}` : `
          <div class="notice notice--info">
            ${icons.info}
            <p>This account is not linked to a club yet. In Firestore Console, add <span class="mono">clubExecs/${esc(execAuth.uid)}</span> with <span class="mono">clubs: ["writers"]</span>.</p>
          </div>`}
        <button type="button" class="btn btn--secondary btn--block" id="exec-signout">Sign out</button>
      </section>`;
    } else {
      execSection = `
      <section class="section" aria-labelledby="exec-signin-title">
        <h2 class="section-title" id="exec-signin-title">Club executive sign-in</h2>
        <p class="hint">Organisers sign in here to publish and edit events for their club.</p>
        <form id="exec-signin-form" class="stack-sm" novalidate>
          <p class="notice notice--error" id="exec-signin-error" role="alert" hidden></p>
          <div class="field">
            <label for="exec-email" class="label">Email</label>
            <input id="exec-email" name="email" type="email" autocomplete="email" required>
          </div>
          <div class="field">
            <label for="exec-password" class="label">Password</label>
            <input id="exec-password" name="password" type="password" autocomplete="current-password" required>
          </div>
          <button type="submit" class="btn btn--secondary btn--block" id="exec-signin-btn">Sign in as executive</button>
        </form>
      </section>`;
    }

    main.innerHTML = `
      ${screenHeader({ title: 'Profile' })}

      <section class="card stack-sm profile-id">
        <p class="eyebrow">${role === 'exec' ? 'Club executive' : 'Student'}</p>
        <p>Student ID <span class="mono">${esc(profile.studentId)}</span></p>
        ${role === 'exec' && execClub ? `<p>Posting for <strong>${esc(execClub.name)}</strong></p>` : ''}
      </section>

      ${execSection}

      ${role === 'student' ? `
      <section class="section" aria-labelledby="interests-title">
        <div class="section-head">
          <h2 class="section-title" id="interests-title">Interests</h2>
        </div>
        ${profile.interests.length
          ? `<ul class="tag-list">${profile.interests.map((i) => `<li class="tag">${esc(i)}</li>`).join('')}</ul>`
          : '<p class="hint">No interests chosen yet. We show popular events instead.</p>'}
        <p class="hint">${profile.busy.length ? `${profile.busy.length} class hours in your timetable.` : 'No class hours in your timetable.'}</p>
        <a class="btn btn--secondary btn--block" href="#/setup">${icons.edit}Edit interests and timetable</a>
      </section>

      <section class="section" aria-labelledby="follows-title">
        <h2 class="section-title" id="follows-title">Clubs you follow</h2>
        ${follows.length
          ? `<ul class="link-list">${follows.map((c) => `<li><a href="#/club/${esc(c.id)}">${esc(c.name)}</a></li>`).join('')}</ul>`
          : '<p class="hint">You do not follow any clubs yet. <a href="#/clubs">Browse clubs</a>.</p>'}
      </section>` : ''}

      <section class="section" aria-labelledby="app-title">
        <h2 class="section-title" id="app-title">App</h2>
        <div id="install-area"></div>
        ${role === 'student' ? '<button type="button" class="btn btn--secondary btn--block" id="take-tour">Take the tour</button>' : ''}
        ${!configured ? '<p class="hint">Local mode: add your Firebase config in <code>js/firebase-config.js</code> to sync events and RSVPs across devices.</p>' : ''}
        ${demoMode ? `
        <button type="button" class="btn btn--danger-text btn--block" id="reset">Reset demo data</button>
        <p class="hint">Clears RSVPs, saved events, follows, stamps, interests and organiser changes on this device.</p>` : ''}
      </section>

      ${isDesktop() ? phoneSection() : ''}`;

    /* ---- role switch (local/demo or authorized exec) ---- */
    main.querySelectorAll('input[name="role"]').forEach((radio) => radio.addEventListener('change', () => {
      if (radio.value === 'exec' && !store.canUseExec()) return;
      store.setRole(radio.value);
      refresh();
      toast(radio.value === 'exec'
        ? 'Switched to Club executive. Use Dashboard and Create in the menu below.'
        : 'Switched to Student view.', { type: 'info' });
    }));

    main.querySelector('#exec-club')?.addEventListener('change', (e) => {
      store.setExecClubId(e.target.value);
      refresh();
      toast(`Now posting for ${getClub(e.target.value)?.name}.`, { type: 'info' });
    });

    /* ---- Firebase exec sign-in / sign-out ---- */
    main.querySelector('#exec-signin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errBox = main.querySelector('#exec-signin-error');
      const btn = main.querySelector('#exec-signin-btn');
      const email = (form.elements.email.value || '').trim();
      const password = form.elements.password.value || '';
      if (!email || !password) {
        errBox.textContent = 'Enter both your email and password.';
        errBox.hidden = false;
        return;
      }
      errBox.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      try {
        const fb = await import('../firebase.js');
        const { clubs } = await fb.signInExec(email, password);
        await syncAuthState();
        if (clubs.length) {
          store.setRole('exec');
          toast(`Signed in for ${getClub(clubs[0])?.name || clubs[0]}.`);
        } else {
          toast('Signed in, but no club is assigned to this account yet.', { type: 'info' });
        }
        // Signed in from a scanned check-in code: go back to it.
        let back = null;
        try { back = sessionStorage.getItem(AFTER_SIGN_IN); sessionStorage.removeItem(AFTER_SIGN_IN); } catch { /* private mode */ }
        if (back && clubs.length) navigate(back);
        else refresh();
      } catch (err) {
        errBox.textContent = authErrorText(err);
        errBox.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Sign in as executive';
      }
    });

    main.querySelector('#exec-signout')?.addEventListener('click', async () => {
      try {
        const fb = await import('../firebase.js');
        await fb.signOutExec();
        store.setRole('student');
        await syncAuthState();
        toast('Signed out. Switched back to Student view.', { type: 'info' });
        refresh();
      } catch {
        toast('Could not sign out. Check your connection and try again.', { type: 'error' });
      }
    });

    /* ---- install ---- */
    const installArea = main.querySelector('#install-area');
    const drawInstall = () => {
      if (isStandalone()) {
        installArea.innerHTML = `<p class="hint">${icons.check}<span>CampusConnect is installed on this device.</span></p>`;
      } else if (canPromptInstall()) {
        installArea.innerHTML = `<button type="button" class="btn btn--secondary btn--block" id="install-btn">${icons.download}Install app</button>`;
        installArea.querySelector('#install-btn').addEventListener('click', async () => {
          const accepted = await promptInstall();
          if (!accepted) toast('Install cancelled. You can install later from here.', { type: 'info' });
        });
      } else if (isIOS()) {
        installArea.innerHTML = `<p class="hint">${icons.info}<span>To install on iPhone: open in Safari, tap Share, then Add to Home Screen.</span></p>`;
      } else {
        installArea.innerHTML = '';
      }
    };
    drawInstall();
    const stopListening = onInstallAvailabilityChange(drawInstall);

    /* ---- tour ---- */
    main.querySelector('#take-tour')?.addEventListener('click', startTour);

    /* ---- reset (?demo only) ---- */
    main.querySelector('#reset')?.addEventListener('click', () => {
      if (!window.confirm('Reset all demo data on this device? This cannot be undone.')) return;
      store.resetAll();
      toast('Demo data reset.', { type: 'info' });
      location.hash = store.getRole() === 'exec' ? '#/dashboard' : '#/setup';
    });

    return stopListening;
  },
};
