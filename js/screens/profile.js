/**
 * profile.js — Profile and settings
 * - Role switch: Student or Club executive (no real login). The role is
 *   saved per browser tab, so the demo can run both views side by side.
 * - Executive's club (default ACity Tech Society).
 * - Interests, timetable and followed clubs (students).
 * - Install the app, and reset the demo data.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getClubs, getClub } from '../data.js';
import { esc } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { icons } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { canPromptInstall, promptInstall, onInstallAvailabilityChange, isIOS, isStandalone } from '../pwa.js';

export default {
  title: 'Profile',

  render(main, { refresh }) {
    const role = store.getRole();
    const profile = store.getProfile();
    const follows = store.get(KEYS.follows, []).map(getClub).filter(Boolean);
    const execClub = getClub(store.getExecClubId());
    const clubs = getClubs().filter((c) => c.type !== 'department');

    main.innerHTML = `
      ${screenHeader({ title: 'Profile' })}

      <section class="card stack-sm profile-id">
        <p class="eyebrow">${role === 'exec' ? 'Club executive' : 'Student'}</p>
        <p>Student ID <span class="mono">${esc(profile.studentId)}</span></p>
        ${role === 'exec' && execClub ? `<p>Posting for <strong>${esc(execClub.name)}</strong></p>` : ''}
      </section>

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
            ${clubs.map((c) => `<option value="${esc(c.id)}" ${c.id === store.getExecClubId() ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>` : ''}
      </section>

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
        <button type="button" class="btn btn--danger-text btn--block" id="reset">Reset demo data</button>
        <p class="hint">Clears RSVPs, saved events, follows, stamps, interests and organiser changes on this device.</p>
      </section>`;

    /* ---- role switch ---- */
    main.querySelectorAll('input[name="role"]').forEach((radio) => radio.addEventListener('change', () => {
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

    /* ---- reset (confirm first: it cannot be undone) ---- */
    main.querySelector('#reset').addEventListener('click', () => {
      if (!window.confirm('Reset all demo data on this device? This cannot be undone.')) return;
      store.resetAll();
      toast('Demo data reset.', { type: 'info' });
      location.hash = store.getRole() === 'exec' ? '#/dashboard' : '#/setup';
    });

    return stopListening;
  },
};
