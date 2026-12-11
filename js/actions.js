/**
 * actions.js
 * The student actions that appear on several screens and in both layouts
 * (phone and PC): RSVP, Save and Follow. Keeping them in one place means the
 * feedback wording and the Undo behaviour are identical everywhere
 * (consistency), and every action confirms itself with a toast
 * (visibility of system status).
 *
 * Each function changes the stored state, calls `refresh` to redraw the
 * screen, then shows the toast.
 */
import * as store from './store.js';
import { KEYS } from './store.js';
import { downloadICS } from './calendar.js';
import { appLink } from './utils.js';
import { toast } from './components/toast.js';

/** RSVP or cancel. Cancelling offers Undo; RSVP offers to add the event to a calendar. */
export function toggleRsvp(ev, refresh) {
  const going = store.toggleId(KEYS.rsvps, ev.id);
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
      onAction: () => { store.toggleId(KEYS.rsvps, ev.id, true); refresh(); toast('RSVP restored.'); },
    });
  }
}

/** Save or unsave (bookmark). Unsaving offers Undo. */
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
export function toggleFollow(club, refresh) {
  const following = store.toggleId(KEYS.follows, club.id);
  refresh();
  if (following) {
    toast(`Following ${club.name}. Their events now show in “This week for you”.`);
  } else {
    toast(`Unfollowed ${club.name}.`, {
      type: 'info',
      action: 'Undo',
      onAction: () => { store.toggleId(KEYS.follows, club.id, true); refresh(); toast(`Following ${club.name} again.`); },
    });
  }
}
