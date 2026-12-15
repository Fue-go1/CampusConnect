/**
 * actions.js
 * The student actions that appear on several screens and in both layouts
 * (phone and PC): RSVP, Save and Follow. Keeping them in one place means the
 * feedback wording and the Undo behaviour are identical everywhere
 * (consistency), and every action confirms itself with a toast
 * (visibility of system status).
 *
 * Writes RSVPs and Follows to Firestore when connected, while keeping
 * localStorage updated so offline views and My events continue working.
 */
import * as store from './store.js';
import { KEYS } from './store.js';
import { isRemoteActive } from './data.js';
import { downloadICS } from './calendar.js';
import { appLink } from './utils.js';
import { toast } from './components/toast.js';

async function syncRemoteRsvp(eventId, going) {
  if (!isRemoteActive()) return;
  const fb = await import('./firebase.js');
  const { studentId } = store.getProfile();
  await fb.setRsvp(eventId, going, studentId);
}

async function syncRemoteFollow(clubId, following) {
  if (!isRemoteActive()) return;
  const fb = await import('./firebase.js');
  await fb.setFollow(clubId, following);
}

/** RSVP or cancel. Cancelling offers Undo; RSVP offers to add the event to a calendar. */
export async function toggleRsvp(ev, refresh) {
  const want = !store.isGoing(ev.id);
  try {
    await syncRemoteRsvp(ev.id, want);
  } catch (err) {
    console.warn('RSVP failed:', err);
    toast(err.message && /full/i.test(err.message)
      ? 'This event is full.'
      : 'Could not update RSVP. Check your connection and try again.', {
      type: 'error',
      action: 'Retry',
      onAction: () => toggleRsvp(ev, refresh),
    });
    return;
  }

  const going = store.toggleId(KEYS.rsvps, ev.id, want);
  refresh();
  if (going) {
    toast(`You’re going to ${ev.title}. Add it to your calendar?`, {
      action: 'Add',
      onAction: () => {
        downloadICS(ev, appLink(`#/event/${ev.id}`));
        toast('Calendar file downloaded. Open it to add the event.');
      },
    });
  } else {
    toast('RSVP cancelled.', {
      type: 'info',
      action: 'Undo',
      onAction: async () => {
        try {
          await syncRemoteRsvp(ev.id, true);
          store.toggleId(KEYS.rsvps, ev.id, true);
          refresh();
          toast('RSVP restored.');
        } catch {
          toast('Could not restore RSVP. Check your connection.', { type: 'error' });
        }
      },
    });
  }
}

/** Save or unsave (bookmark). Kept in localStorage. Unsaving offers Undo. */
export function toggleSave(ev, refresh) {
  const saved = store.toggleId(KEYS.saved, ev.id);
  refresh();
  if (saved) {
    toast('Saved. Find it in My events.');
  } else {
    toast('Removed from saved.', {
      type: 'info',
      action: 'Undo',
      onAction: () => { store.toggleId(KEYS.saved, ev.id, true); refresh(); toast('Saved again.'); },
    });
  }
}

/** Follow or unfollow a club. Unfollowing offers Undo. */
export async function toggleFollow(club, refresh) {
  const want = !store.isFollowing(club.id);
  try {
    await syncRemoteFollow(club.id, want);
  } catch (err) {
    console.warn('Follow failed:', err);
    toast('Could not update follow status. Check your connection and try again.', {
      type: 'error',
      action: 'Retry',
      onAction: () => toggleFollow(club, refresh),
    });
    return;
  }

  const following = store.toggleId(KEYS.follows, club.id, want);
  refresh();
  if (following) {
    toast(`Following ${club.name}. Their events now show in “This week for you”.`);
  } else {
    toast(`Unfollowed ${club.name}.`, {
      type: 'info',
      action: 'Undo',
      onAction: async () => {
        try {
          await syncRemoteFollow(club.id, true);
          store.toggleId(KEYS.follows, club.id, true);
          refresh();
          toast(`Following ${club.name} again.`);
        } catch {
          toast('Could not restore follow. Check your connection.', { type: 'error' });
        }
      },
    });
  }
}
