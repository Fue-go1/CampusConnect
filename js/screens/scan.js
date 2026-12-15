/**
 * scan.js — Check a student in at the door (#/scan/:eventId/:uid)
 * The check-in code in a student's My events is a link to this screen. A club
 * executive scans it with their phone's camera, the app opens here, and one
 * button checks the student in. The check-in is saved in Firestore, and the
 * student's own phone adds the passport stamp as soon as it sees it.
 *
 * Only an executive of the event's club can check a student in, and only a
 * student who RSVP'd (firestore.rules). Anyone else who scans the code is told
 * what it is for, instead of seeing an error.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getEvent, getClub, isRemoteActive } from '../data.js';
import { esc, formatWhen } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { emptyState } from '../components/eventCard.js';
import { icons } from '../components/icons.js';
import { toast } from '../components/toast.js';

/** Where to come back to after signing in on the Profile screen. */
export const AFTER_SIGN_IN = 'cc.afterSignIn';

const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default {
  title: 'Check in a student',
  keepOnSync: true, // the screen looks the student up itself; do not redraw on every database change

  render(main, { param, navigate }) {
    const [eventId = '', uid = ''] = param.split('/');
    const ev = getEvent(eventId);
    const header = screenHeader({ title: 'Check in', eyebrow: ev ? ev.title : '', back: store.getRole() === 'exec' ? `#/checkin/${encodeURIComponent(eventId)}` : '#/discover' });
    if (!ev || !uid) {
      main.innerHTML = `${header}${emptyState({ title: 'This check-in code is not valid', text: 'The event may have been removed. Ask the student to open the code again from My events.', actionLabel: 'Go to Discover', actionHref: '#/discover' })}`;
      return undefined;
    }
    const clubName = getClub(ev.clubId)?.name || 'the club';
    const facts = `<p class="meta">${icons.clock}<span>${esc(formatWhen(ev))} · ${esc(ev.venue)}</span></p>`;

    // Without Firebase (local mode) there is no shared database: check in on this device.
    if (!isRemoteActive()) {
      const done = store.getCheckins()[ev.id];
      main.innerHTML = `${header}<div class="stack">${facts}
        <p class="notice notice--info">Local mode: this checks in the student using this browser.</p>
        ${done ? `<p class="checked-in">${icons.check}<span>Checked in at ${esc(timeOf(done))}.</span></p>`
          : `<button type="button" class="btn btn--primary btn--block btn--lg" id="do-checkin">${icons.check}Check in</button>`}</div>`;
      main.querySelector('#do-checkin')?.addEventListener('click', () => {
        store.toggleId(KEYS.rsvps, ev.id, true);
        store.checkIn(ev.id);
        toast('Checked in. Passport stamp added.');
        navigate(`#/scan/${ev.id}/${uid}`, { replace: true });
      });
      return undefined;
    }

    const auth = store.getExecAuth();
    if (!auth.signedIn || !auth.allowedClubs.includes(ev.clubId)) {
      // A student (or anyone) who scans the code sees what it is for.
      main.innerHTML = `${header}<div class="stack">${facts}
        <p class="notice notice--info">This is a check-in code for ${esc(ev.title)}. At the door, an executive of ${esc(clubName)} scans it to check the student in and give them a passport stamp.</p>
        ${auth.signedIn
          ? `<p class="hint">You are signed in, but not for ${esc(clubName)}.</p>`
          : `<button type="button" class="btn btn--primary btn--block" id="go-signin">Sign in as an executive of ${esc(clubName)}</button>
             <a class="btn btn--secondary btn--block" href="#/event/${esc(ev.id)}">Open the event</a>`}
      </div>`;
      main.querySelector('#go-signin')?.addEventListener('click', () => {
        try { sessionStorage.setItem(AFTER_SIGN_IN, `#/scan/${ev.id}/${uid}`); } catch { /* private mode */ }
        navigate('#/profile');
      });
      return undefined;
    }

    // An executive of this club: work in the organiser view for this club
    // (drawn again so that the menu shows the organiser screens).
    if (store.getRole() !== 'exec' || store.getExecClubId() !== ev.clubId) {
      store.setRole('exec');
      store.setExecClubId(ev.clubId);
      navigate(location.hash, { replace: true });
      return undefined;
    }

    main.innerHTML = `${header}<div class="stack">${facts}
      <div id="scan-body" class="stack" aria-live="polite"><p class="loading" role="status">Looking up the student…</p></div></div>`;
    const body = main.querySelector('#scan-body');
    let left = false;

    const draw = async () => {
      let rsvp;
      let at;
      try {
        const fb = await import('../firebase.js');
        [rsvp, at] = await Promise.all([fb.getRsvpRecord(ev.id, uid), fb.getCheckin(ev.id, uid)]);
      } catch (err) {
        console.warn(err);
        if (left) return;
        body.innerHTML = `<p class="notice notice--error">Could not look up this student. Check your connection and try again.</p>
          <button type="button" class="btn btn--secondary btn--block" id="retry">Try again</button>`;
        body.querySelector('#retry').addEventListener('click', draw);
        return;
      }
      if (left) return;
      const who = `<p class="scan-who"><span>Student ID</span><strong class="mono">${esc(rsvp?.studentId || 'unknown')}</strong></p>`;
      if (!rsvp) {
        body.innerHTML = `<p class="notice notice--error">This student has not RSVP'd to ${esc(ev.title)}, so they cannot be checked in. Ask them to tap RSVP on the event page, then scan their code again.</p>`;
      } else if (at) {
        body.innerHTML = `${who}<p class="checked-in">${icons.check}<span>Checked in at ${esc(timeOf(at))}. Their passport stamp has been added.</span></p>
          <a class="btn btn--primary btn--block" href="#/checkin/${esc(ev.id)}">See everyone checked in</a>
          <button type="button" class="btn btn--danger-text btn--block" id="undo">Remove this check-in</button>`;
      } else {
        body.innerHTML = `${who}<button type="button" class="btn btn--primary btn--block btn--lg" id="do-checkin">${icons.check}Check in</button>`;
        body.querySelector('#do-checkin').focus();
      }
      body.querySelector('#do-checkin')?.addEventListener('click', () => change(true, rsvp));
      body.querySelector('#undo')?.addEventListener('click', () => change(false, rsvp));
    };

    const change = async (on, rsvp) => {
      body.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      try {
        const fb = await import('../firebase.js');
        await fb.setCheckin(ev.id, uid, rsvp?.studentId, on);
        toast(on ? `Student ${rsvp?.studentId || ''} checked in. Scan the next code.` : 'Check-in removed.', on ? {} : { type: 'info' });
      } catch (err) {
        console.warn(err);
        toast('Could not save the check-in. Check your connection and try again.', { type: 'error' });
      }
      draw();
    };

    draw();
    return () => { left = true; };
  },
};
