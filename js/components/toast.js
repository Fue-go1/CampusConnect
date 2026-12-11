/**
 * toast.js
 * Short confirmation messages at the bottom of the screen (visibility of
 * system status). Every action (RSVP, save, follow, publish, check-in)
 * calls toast() so the user sees that it worked.
 *
 * A toast can carry one action button, used for "Undo" after un-RSVP or
 * unsave (error recovery). The container is an aria-live region, so screen
 * readers announce the message without moving keyboard focus.
 */
import { esc } from '../utils.js';
import { icons } from './icons.js';

let current = null;

/**
 * Shows a toast.
 * @param {string} message
 * @param {{ action?: string, onAction?: Function, type?: 'success'|'info'|'error', duration?: number }} options
 */
export function toast(message, { action, onAction, type = 'success', duration } = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  dismissToast();

  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  const icon = type === 'error' ? icons.alert : type === 'info' ? icons.info : icons.check;
  el.innerHTML = `
    <span class="toast__icon">${icon}</span>
    <span class="toast__msg">${esc(message)}</span>
    ${action ? `<button type="button" class="toast__action">${esc(action)}</button>` : ''}
    <button type="button" class="toast__close" aria-label="Dismiss message">${icons.close}</button>`;

  if (action) {
    el.querySelector('.toast__action').addEventListener('click', () => {
      dismissToast();
      onAction && onAction();
    });
  }
  el.querySelector('.toast__close').addEventListener('click', dismissToast);

  region.appendChild(el);
  // Toasts with an action stay longer so there is time to press Undo.
  const ms = duration ?? (action ? 7000 : 3500);
  let timer = setTimeout(dismissToast, ms);
  // Pause while the pointer or keyboard focus is on the toast.
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('focusin', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => { timer = setTimeout(dismissToast, 3000); });
  current = { el, get timer() { return timer; } };
}

export function dismissToast() {
  if (!current) return;
  clearTimeout(current.timer);
  current.el.remove();
  current = null;
}
