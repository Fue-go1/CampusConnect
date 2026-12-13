/**
 * setup.js — Screen 01: Interest set-up
 * Shown on first launch (and later from Profile). The student picks
 * interests and taps the hours they are in class. Recommendations use both:
 * interests decide what is relevant, the timetable hides events that clash.
 * "Skip" is always available; skipping shows popular events instead.
 *
 * Phone (Figma 01): "Step 1 of 1", the interest chips, the timetable with
 * busy hours filled dark, and "Show my events" / "Skip for now" at the
 * bottom of the screen.
 * On a PC (Figma D01) the same form sits in a centred white card, with the
 * logo on top and the two buttons side by side at the bottom right.
 */
import * as store from '../store.js';
import { CATEGORIES, esc, hourLabel, isDesktop } from '../utils.js';
import { DAYS, DAY_NAMES, HOURS, slotKey } from '../recommend.js';
import { screenHeader, logo } from '../components/layout.js';
import { toast } from '../components/toast.js';

export default {
  title: 'Your interests',
  roles: ['student'],
  keepOnSync: true, // do not wipe unsaved choices if another tab changes storage

  render(main, { navigate }) {
    const profile = store.getProfile();
    const firstTime = !profile.onboarded && !profile.skipped;
    const interests = new Set(profile.interests);
    const busy = new Set(profile.busy);
    const desktop = isDesktop();

    main.innerHTML = `
      <div class="setup-card">
      ${desktop && firstTime ? `<p class="setup-card__logo">${logo()}</p>` : ''}
      ${screenHeader({
        title: firstTime ? 'What are you into?' : 'Interests and timetable',
        eyebrow: firstTime ? 'Step 1 of 1' : '',
        back: firstTime ? '' : '#/profile',
      })}
      <form class="stack" id="setup-form" novalidate>
        <p class="lead">Tell us what you like so we can show you events worth your time. You can change this later.</p>

        <fieldset class="field">
          <legend class="section-title setup-legend">Pick your interests</legend>
          <p class="hint setup-legend" id="interest-hint">Choose as many as you like.</p>
          <div class="chips" role="group" aria-describedby="interest-hint">
            ${CATEGORIES.map((c) => `
              <button type="button" class="chip" data-interest="${esc(c)}" aria-pressed="${interests.has(c)}">
                <span class="chip__tick" aria-hidden="true">✓</span>${esc(c)}</button>`).join('')}
          </div>
          <p class="field-error" id="interest-error" hidden></p>
        </fieldset>

        <section class="field" aria-labelledby="tt-title">
          <h2 class="section-title" id="tt-title">When are your classes?</h2>
          <p class="hint" id="tt-hint">${desktop ? 'Click' : 'Tap'} your busy times, or ${desktop ? 'hold the mouse button and drag' : 'drag your finger'} across the grid to mark several at once. We only suggest events when you are free.<span class="kbd-hint"> Use the arrow keys to move around the grid.</span></p>
          <div class="timetable-wrap">
            <table class="timetable" aria-describedby="tt-hint">
              <caption class="sr-only">Weekly timetable, Monday to Friday, 8 AM to 6 PM</caption>
              <thead><tr><th scope="col"><span class="sr-only">Time</span></th>
                ${DAYS.map((d) => `<th scope="col"><abbr title="${DAY_NAMES[d]}">${d}</abbr></th>`).join('')}</tr></thead>
              <tbody>
                ${HOURS.map((h, r) => `<tr><th scope="row">${hourLabel(h)}</th>
                  ${DAYS.map((d, c) => {
                    const key = slotKey(d, h);
                    const on = busy.has(key);
                    return `<td><button type="button" class="slot" data-slot="${key}" data-row="${r}" data-col="${c}"
                      tabindex="${r === 0 && c === 0 ? 0 : -1}" aria-pressed="${on}"
                      aria-label="${DAY_NAMES[d]} ${hourLabel(h)} to ${hourLabel(h + 1)}, class"><span aria-hidden="true">${on ? 'Class' : ''}</span></button></td>`;
                  }).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="tt-foot">
            <p class="tt-legend"><span class="tt-legend__swatch" aria-hidden="true"></span>Class (busy)</p>
            <p class="hint" id="busy-count" aria-live="polite"></p>
            <button type="button" class="btn btn--text btn--small" id="clear-timetable">Clear timetable</button>
          </div>
        </section>

        <div class="action-bar setup-actions">
          <button type="submit" class="btn btn--primary btn--block">${firstTime ? 'Show my events' : 'Save changes'}</button>
          ${firstTime ? `<button type="button" class="btn ${desktop ? 'btn--secondary' : 'btn--text btn--muted'} btn--block" id="skip">Skip for now</button>` : ''}
        </div>
      </form>
      </div>`;

    // First launch: hide the bottom menu until set-up is finished or skipped.
    document.body.classList.toggle('is-onboarding', firstTime);

    const form = main.querySelector('#setup-form');
    const error = main.querySelector('#interest-error');
    const busyCount = main.querySelector('#busy-count');

    const updateBusyCount = () => {
      busyCount.textContent = busy.size ? `${busy.size} class hour${busy.size === 1 ? '' : 's'} marked.` : 'No class hours marked yet.';
    };
    updateBusyCount();

    // Interest chips: toggle on tap.
    main.querySelectorAll('[data-interest]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const name = chip.dataset.interest;
        if (interests.has(name)) interests.delete(name); else interests.add(name);
        chip.setAttribute('aria-pressed', interests.has(name));
        error.hidden = true;
      });
    });

    // Timetable slots: toggle busy. The cell shows the word "Class" as well
    // as a colour, so the state is not shown by colour alone.
    const setSlot = (btn, on) => {
      const key = btn.dataset.slot;
      if (on) busy.add(key); else busy.delete(key);
      btn.setAttribute('aria-pressed', on);
      btn.querySelector('span').textContent = on ? 'Class' : '';
    };
    const slots = [...main.querySelectorAll('.slot')];
    const grid = main.querySelector('.timetable');

    // Drag to select (mouse, touch or pen): press on a slot and drag. Every
    // slot in the rectangle between the first slot and the pointer takes the
    // first slot's new state, so starting on a free hour marks classes and
    // starting on a class clears them. Escape cancels the drag.
    let drag = null; // { r, c, on, before: Set of busy keys at the start, last: slot under the pointer }
    let fromPointer = false; // the next click was already handled by the pointer

    const paintRect = (toR, toC) => {
      const [r1, r2] = [Math.min(drag.r, toR), Math.max(drag.r, toR)];
      const [c1, c2] = [Math.min(drag.c, toC), Math.max(drag.c, toC)];
      slots.forEach((btn) => {
        const r = Number(btn.dataset.row);
        const c = Number(btn.dataset.col);
        const inside = r >= r1 && r <= r2 && c >= c1 && c <= c2;
        setSlot(btn, inside ? drag.on : drag.before.has(btn.dataset.slot));
      });
    };
    const endDrag = (cancel) => {
      if (!drag) return;
      if (cancel) slots.forEach((btn) => setSlot(btn, drag.before.has(btn.dataset.slot)));
      grid.classList.remove('is-dragging');
      drag = null;
      updateBusyCount();
    };

    grid.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('.slot');
      if (!btn || !e.isPrimary || e.button !== 0) return;
      // Touch captures the pointer to the first slot; release it so the
      // slot under the finger can be found while dragging.
      if (btn.hasPointerCapture?.(e.pointerId)) btn.releasePointerCapture(e.pointerId);
      fromPointer = true;
      drag = {
        r: Number(btn.dataset.row), c: Number(btn.dataset.col),
        on: !busy.has(btn.dataset.slot), before: new Set(busy), last: btn,
      };
      grid.classList.add('is-dragging');
      paintRect(drag.r, drag.c);
    });
    window.addEventListener('pointermove', onPointerMove);
    function onPointerMove(e) {
      if (!drag || !e.isPrimary) return;
      const btn = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot');
      if (!btn || btn === drag.last || !grid.contains(btn)) return;
      drag.last = btn;
      paintRect(Number(btn.dataset.row), Number(btn.dataset.col));
    }
    const onPointerUp = () => endDrag(false);
    const onPointerCancel = () => endDrag(true);
    const onKey = (e) => { if (e.key === 'Escape' && drag) { e.preventDefault(); endDrag(true); } };
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKey);

    // Keyboard (Enter or Space) still toggles one slot. A mouse or touch
    // press was already handled on pointerdown, so its click is skipped.
    slots.forEach((btn) => btn.addEventListener('click', (e) => {
      if (fromPointer && e.detail !== 0) { fromPointer = false; return; }
      setSlot(btn, !busy.has(btn.dataset.slot));
      updateBusyCount();
    }));

    // Roving tabindex: Tab enters the grid once, arrow keys move inside it,
    // so keyboard users do not have to press Tab 50 times.
    grid.addEventListener('keydown', (e) => {
      const btn = e.target.closest('.slot');
      if (!btn) return;
      let r = Number(btn.dataset.row);
      let c = Number(btn.dataset.col);
      const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (!moves[e.key]) return;
      e.preventDefault();
      r = Math.min(HOURS.length - 1, Math.max(0, r + moves[e.key][0]));
      c = Math.min(DAYS.length - 1, Math.max(0, c + moves[e.key][1]));
      const next = main.querySelector(`.slot[data-row="${r}"][data-col="${c}"]`);
      btn.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });

    main.querySelector('#clear-timetable').addEventListener('click', () => {
      if (!busy.size) return;
      const previous = new Set(busy);
      slots.forEach((btn) => setSlot(btn, false));
      updateBusyCount();
      toast('Timetable cleared.', {
        action: 'Undo',
        onAction: () => { slots.forEach((btn) => setSlot(btn, previous.has(btn.dataset.slot))); updateBusyCount(); },
      });
    });

    main.querySelector('#skip')?.addEventListener('click', () => {
      store.saveProfile({ skipped: true, busy: [...busy] });
      toast('Showing popular events. You can add interests later in Profile.', { type: 'info' });
      navigate('#/discover');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (interests.size === 0) {
        error.textContent = 'Pick at least one interest, or choose “Skip for now” to see popular events.';
        error.hidden = false;
        main.querySelector('[data-interest]').focus();
        return;
      }
      // Keep the category order from CATEGORIES for consistent labels.
      store.saveProfile({
        interests: CATEGORIES.filter((c) => interests.has(c)),
        busy: [...busy],
        onboarded: true,
        skipped: false,
      });
      toast(firstTime ? 'All set. Here are events picked for you.' : 'Interests and timetable saved.');
      navigate(firstTime ? '#/discover' : '#/profile');
    });

    return () => {
      document.body.classList.remove('is-onboarding');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKey);
    };
  },
};
