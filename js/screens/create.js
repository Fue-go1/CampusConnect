/**
 * create.js — Screen 08: Create event (club executives), also used to edit.
 *   #/create      new event
 *   #/edit/e04    edit an existing event and send an update to students
 *
 * - Live preview: the event card and detail exactly as students will see
 *   them, redrawn on every keystroke (bridges the gulf of evaluation: the
 *   organiser sees the result before publishing).
 * - Inline validation next to each field (required fields, end after start,
 *   no past dates, at most 2 categories). Errors appear after a field is
 *   left, and all at once on submit, with focus moved to the first problem.
 * - Poster (optional): the organiser adds a picture, sees it in the poster
 *   frame straight away, and can add a moving effect (posterUpload.js,
 *   posterMotion.js). It can be replaced or removed before saving.
 * - After publishing: success screen with "Share to WhatsApp" and "Copy link".
 * - "Save draft" keeps an unfinished new event for this club on this device
 *   and fills the form with it next time (with Undo-style "Discard").
 *
 * Phone (Figma 08): back arrow, "New event" with the club underneath, the
 * fields, the live preview card, and Save draft / Publish in a bar fixed to
 * the bottom of the screen (the bottom navigation is hidden here).
 * On a PC (Figma D08) Save draft and Publish sit in the header, the form is
 * a white card and the live preview is a column on the right. The page has
 * both sets of buttons and CSS shows the right one, so resizing the window
 * never wipes a half-filled form.
 */
import * as store from '../store.js';
import { KEYS } from '../store.js';
import { getClub, getEvent, getRawEvent, publishEvent, editEvent, onRemoteUpdate } from '../data.js';
import { CATEGORIES, esc, todayISO, formatDate, formatTimeRange, appLink, now, plural } from '../utils.js';
import { screenHeader } from '../components/layout.js';
import { eventCard, eventMedia, emptyState, featureCard } from '../components/eventCard.js';
import { preparePoster, POSTER_TYPES } from '../components/posterUpload.js';
import { POSTER_EFFECTS, hasOwnMotion, initPosterMotion } from '../components/posterMotion.js';
import { icons } from '../components/icons.js';
import { toast } from '../components/toast.js';
import { shareText, copyText } from './event.js';

const MAX_TAGS = 2;

/** Reads the form into a plain object. */
function readForm(form) {
  const f = new FormData(form);
  const tbc = f.get('tbc') === 'on';
  return {
    title: (f.get('title') || '').trim(),
    date: f.get('date') || '',
    start: tbc ? null : (f.get('start') || ''),
    end: tbc ? null : (f.get('end') || ''),
    tbc,
    venue: (f.get('venue') || '').trim(),
    cost: (f.get('cost') || '').trim() || 'Free',
    bring: (f.get('bring') || '').trim() || 'Nothing',
    description: (f.get('description') || '').trim(),
    tags: f.getAll('tags'),
    capacity: f.get('capacity') === '' ? NaN : Number(f.get('capacity')),
    message: (f.get('message') || '').trim(),
    posterEffect: f.get('posterEffect') || null,
  };
}

/**
 * Validation rules. Returns { fieldName: 'message' } for every problem.
 * `minCapacity` is the number already going (when editing), so capacity
 * cannot be set below the RSVPs already made.
 */
export function validate(v, { minCapacity = 0, today = todayISO(), nowTime = now() } = {}) {
  const errors = {};
  if (!v.title) errors.title = 'Enter a title.';
  else if (v.title.length < 3) errors.title = 'The title should be at least 3 characters.';

  if (!v.date) errors.date = 'Choose a date.';
  else if (v.date < today) errors.date = 'This date is in the past. Choose today or a later date.';

  if (!v.tbc) {
    if (!v.start) errors.start = 'Enter a start time, or tick “Time to be confirmed”.';
    if (!v.end) errors.end = 'Enter an end time.';
    if (v.start && v.end && v.end <= v.start) errors.end = 'The end time must be after the start time.';
    if (!errors.date && !errors.start && v.date === today) {
      const nowHM = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}`;
      if (v.start <= nowHM) errors.start = 'This start time has already passed today.';
    }
  }

  if (!v.venue) errors.venue = 'Enter a venue so students know where to go.';
  if (!v.description) errors.description = 'Add a short description.';
  else if (v.description.length < 10) errors.description = 'Write at least 10 characters so students know what to expect.';
  if (v.tags.length === 0) errors.tags = 'Choose at least one category.';
  else if (v.tags.length > MAX_TAGS) errors.tags = `Choose at most ${MAX_TAGS} categories.`;

  if (Number.isNaN(v.capacity)) errors.capacity = 'Enter how many people can come.';
  else if (!Number.isInteger(v.capacity) || v.capacity < 1) errors.capacity = 'Capacity must be a whole number, 1 or more.';
  else if (v.capacity > 5000) errors.capacity = 'Capacity must be 5000 or less.';
  else if (v.capacity < minCapacity) errors.capacity = `${minCapacity} students have already RSVP’d, so capacity cannot be lower than ${minCapacity}.`;
  return errors;
}

function field({ name, label, type = 'text', value = '', hint = '', required = true, attrs = '' }) {
  return `
  <div class="field" data-field="${name}">
    <label class="label" for="f-${name}">${esc(label)}${required ? '<span class="req" aria-hidden="true"> *</span>' : ' <span class="optional">(optional)</span>'}</label>
    ${hint ? `<p class="hint" id="f-${name}-hint">${esc(hint)}</p>` : ''}
    ${type === 'textarea'
      ? `<textarea id="f-${name}" name="${name}" rows="4" ${attrs}${required ? ' aria-required="true"' : ''} aria-describedby="${hint ? `f-${name}-hint ` : ''}f-${name}-error">${esc(value)}</textarea>`
      : `<input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}${required ? ' aria-required="true"' : ''} aria-describedby="${hint ? `f-${name}-hint ` : ''}f-${name}-error">`}
    <p class="field-error" id="f-${name}-error" hidden></p>
  </div>`;
}

export default {
  title: (param) => (param ? 'Edit event' : 'Create event'),
  roles: ['exec'],
  keepOnSync: true, // never wipe a half-filled form because another tab changed storage

  render(main, { param, route, navigate }) {
    const editing = route === 'edit';
    const clubId = store.getExecClubId();
    const club = getClub(clubId);
    const raw = editing ? getRawEvent(param) : null;
    const current = editing ? getEvent(param) : null;

    if (editing && (!raw || raw.clubId !== clubId)) {
      main.innerHTML = `${screenHeader({ title: 'Edit event', back: '#/dashboard' })}
        ${emptyState({ title: raw ? 'This event belongs to another club' : 'Event not found', text: raw ? `You are posting for ${club?.name}. Switch club on the Profile screen to edit it.` : '', actionLabel: 'Back to dashboard', actionHref: '#/dashboard' })}`;
      return;
    }

    const draft = editing ? null : store.get(KEYS.drafts, {})[clubId];
    const blank = { title: '', date: '', start: '', end: '', venue: '', cost: 'Free', bring: '', description: '', tags: [], capacity: 30 };
    const v0 = current || (draft ? { ...blank, ...draft, capacity: Number.isNaN(draft.capacity) || draft.capacity == null ? '' : draft.capacity } : blank);
    const tbc0 = editing ? !current.start : Boolean(draft?.tbc);

    main.innerHTML = `
      <div class="create-head">
        ${screenHeader({
          title: editing ? 'Edit event' : 'New event',
          eyebrow: club ? club.name : '',
          back: '#/dashboard',
        })}
        <p class="create-head__sub">${esc(club ? `${club.name} · Executive` : 'Club executive')}</p>
        <div class="create-head__actions desk-only">
          ${editing ? '<a class="btn btn--secondary" href="#/dashboard">Cancel</a>' : '<button type="button" class="btn btn--secondary" data-save-draft>Save draft</button>'}
          <button type="submit" form="event-form" class="btn btn--primary">${editing ? 'Save and send update' : 'Publish'}</button>
        </div>
      </div>
      <div class="create-layout">
        <form id="event-form" class="create-form" novalidate>
          <div class="notice notice--error" id="error-summary" role="alert" tabindex="-1" hidden></div>
          ${editing ? '<p class="notice notice--info">Changing the date, time or venue shows an “Updated” notice to every student who RSVP’d or saved this event.</p>' : ''}

          ${field({ name: 'title', label: 'Event title', value: v0.title, attrs: 'maxlength="80" autocomplete="off"' })}

          <div class="field-row field-row--when">
            ${field({ name: 'date', label: 'Date', type: 'date', value: v0.date, attrs: `min="${todayISO()}"` })}
            ${field({ name: 'start', label: 'Start time', type: 'time', value: v0.start || '', attrs: tbc0 ? 'disabled' : '' })}
            ${field({ name: 'end', label: 'End time', type: 'time', value: v0.end || '', attrs: tbc0 ? 'disabled' : '' })}
          </div>
          <label class="check"><input type="checkbox" name="tbc" id="f-tbc" ${tbc0 ? 'checked' : ''}> Time to be confirmed</label>

          ${field({ name: 'venue', label: 'Venue', value: v0.venue, hint: 'Room or building, e.g. Room 203', attrs: 'maxlength="80"' })}

          <fieldset class="field" data-field="tags" aria-describedby="f-tags-hint f-tags-error">
            <legend class="label">Category (pick up to 2)<span class="req" aria-hidden="true"> *</span></legend>
            <p class="hint" id="f-tags-hint">Pick 1 or 2. Students who chose these interests will see the event.</p>
            <div class="chips">
              ${CATEGORIES.map((c) => `<label class="chip chip--check"><input type="checkbox" name="tags" value="${esc(c)}" ${v0.tags.includes(c) ? 'checked' : ''}><span><span class="chip__tick" aria-hidden="true">✓</span>${esc(c)}</span></label>`).join('')}
            </div>
            <p class="field-error" id="f-tags-error" hidden></p>
          </fieldset>

          <div class="field-row">
            ${field({ name: 'cost', label: 'Cost', value: v0.cost, required: false, attrs: 'maxlength="40" placeholder="Free"' })}
            ${field({ name: 'capacity', label: 'Capacity', type: 'number', value: v0.capacity ?? '', attrs: 'min="1" max="5000" step="1" inputmode="numeric"' })}
          </div>
          ${field({ name: 'bring', label: 'What to bring', value: v0.bring === 'Nothing' ? '' : v0.bring, required: false, attrs: 'maxlength="80" placeholder="Nothing"' })}
          ${field({ name: 'description', label: 'Description', type: 'textarea', value: v0.description, hint: 'What will happen, and who is it for?', attrs: 'maxlength="500"' })}
          <p class="char-count hint" id="desc-count" aria-live="polite"></p>

          <fieldset class="field poster-field" data-field="poster" aria-describedby="f-poster-hint f-poster-error">
            <legend class="label">Poster <span class="optional">(optional)</span></legend>
            <p class="hint" id="f-poster-hint">A JPG, PNG or WebP picture. Portrait flyers fit best. Keep the date and venue in the fields above too, so everyone can read them.</p>
            <div class="poster-field__row">
              <div id="poster-frame" class="poster-field__frame"></div>
              <div class="poster-field__controls">
                <label class="btn btn--secondary poster-field__pick">
                  <input type="file" id="f-poster" accept="${POSTER_TYPES.join(',')}" aria-describedby="f-poster-hint f-poster-error">
                  ${icons.upload}<span id="poster-pick-label">Add a picture</span>
                </label>
                <button type="button" class="btn btn--text" id="poster-remove" hidden>Remove picture</button>
              </div>
            </div>
            <p class="sr-only" id="poster-status" role="status"></p>
            <p class="field-error" id="f-poster-error" role="alert" hidden></p>
            <fieldset class="poster-field__effects" id="poster-effects" hidden>
              <legend class="label">Animation</legend>
              <div class="segmented">
                ${[['', 'None'], ...Object.entries(POSTER_EFFECTS)].map(([value, name]) => `<label class="segmented__item"><input type="radio" name="posterEffect" value="${value}" ${(v0.posterEffect || '') === value ? 'checked' : ''}><span>${esc(name)}</span></label>`).join('')}
              </div>
              <p class="hint">Plays on the event page, where students can pause it.</p>
            </fieldset>
          </fieldset>

          ${editing ? field({ name: 'message', label: 'Message to attendees', type: 'textarea', required: false, hint: 'Optional. Shown with the update, e.g. “The lab is being cleaned, so we moved.”', attrs: 'maxlength="200"' }) : ''}

          <div class="sticky-cta create-bar mobile-only">
            ${editing ? '<a class="btn btn--secondary" href="#/dashboard">Cancel</a>' : '<button type="button" class="btn btn--secondary" data-save-draft>Save draft</button>'}
            <button type="submit" class="btn btn--primary">${editing ? 'Send update' : 'Publish'}</button>
          </div>
        </form>

        <aside class="preview" aria-labelledby="preview-title">
          <h2 class="section-title" id="preview-title">Live preview<span class="preview__sub"> · What students see</span></h2>
          <div id="preview-card"></div>
          <p class="hint desk-only">The preview updates as you type, so you can check the event before publishing.</p>
          <details class="preview-detail">
            <summary>Show full event page</summary>
            <div id="preview-detail"></div>
          </details>
        </aside>
      </div>`;

    const form = main.querySelector('#event-form');
    const summary = main.querySelector('#error-summary');
    const touched = new Set();
    const minCapacity = editing ? current.going : 0;

    /* ---------- poster ---------- */
    // image: undefined = unchanged, null = removed, Blob = new picture.
    const poster = { image: undefined, url: current?.poster || null, ownUrl: null, busy: false };
    const hasPoster = () => Boolean(poster.image === undefined ? current?.poster || raw?.poster : poster.image);
    let stopMotion = () => {};
    const drawPoster = () => {
      const v = readForm(form);
      const shown = { title: v.title || 'your event', tags: v.tags, poster: poster.url, posterEffect: v.posterEffect };
      stopMotion();
      const frame = main.querySelector('#poster-frame');
      frame.innerHTML = eventMedia(shown, 'poster-field__media', { animate: true, detail: true });
      stopMotion = initPosterMotion(frame);
      main.querySelector('#poster-pick-label').textContent = hasPoster() ? 'Change picture' : 'Add a picture';
      main.querySelector('#poster-remove').hidden = !hasPoster();
      // Posters with their own animation keep it, so there is nothing to choose.
      main.querySelector('#poster-effects').hidden = !hasPoster() || hasOwnMotion(poster.url);
    };
    const setPoster = (image) => {
      if (poster.ownUrl) URL.revokeObjectURL(poster.ownUrl);
      poster.image = image;
      poster.ownUrl = image ? URL.createObjectURL(image) : null;
      poster.url = poster.ownUrl;
      drawPoster();
      drawPreview();
    };
    // An uploaded picture may still be downloading when the form opens.
    const stopListening = onRemoteUpdate((kind) => {
      if (kind !== 'posters' || poster.url || poster.image !== undefined || !form.isConnected) return;
      poster.url = getEvent(param)?.poster || null;
      drawPoster();
      drawPreview();
    });
    const posterInput = main.querySelector('#f-poster');
    const posterError = (msg) => {
      const el = main.querySelector('#f-poster-error');
      el.hidden = !msg;
      el.innerHTML = msg ? `${icons.alert}<span>${esc(msg)}</span>` : '';
    };
    posterInput.addEventListener('change', async () => {
      const file = posterInput.files[0];
      posterInput.value = ''; // so the same file can be chosen again
      if (!file || poster.busy) return;
      const status = main.querySelector('#poster-status');
      poster.busy = true;
      posterError('');
      main.querySelector('#poster-pick-label').textContent = 'Preparing…';
      try {
        const image = await preparePoster(file);
        if (!form.isConnected) return;
        setPoster(image);
        status.textContent = 'Picture added. It is shown in the preview.';
      } catch (err) {
        if (!form.isConnected) return;
        drawPoster();
        posterError(err.message);
      } finally {
        poster.busy = false;
      }
    });
    main.querySelector('#poster-remove').addEventListener('click', () => {
      setPoster(null);
      posterError('');
      main.querySelector('#poster-status').textContent = 'Picture removed.';
      posterInput.focus();
    });

    /* ---------- live preview ---------- */
    const drawPreview = () => {
      const v = readForm(form);
      const ev = {
        id: param || 'preview',
        title: v.title || 'Your event title',
        clubId,
        club,
        tags: v.tags.length ? v.tags.slice(0, MAX_TAGS) : ['Tech'],
        category: v.tags[0] || 'Tech',
        date: v.date || todayISO(),
        start: v.start || null,
        end: v.end || null,
        timeNote: 'Time to be confirmed',
        venue: v.venue || 'Venue',
        cost: v.cost,
        bring: v.bring,
        description: v.description || 'Your description will appear here.',
        poster: poster.url,
        going: current ? current.going : 0,
        capacity: v.capacity || null,
      };
      const reason = { reason: v.tags[0] ? `Because you picked ${v.tags[0]}` : '', reasonKind: 'interest' };
      // The Discover card, as on Figma 08 and D08.
      main.querySelector('#preview-card').innerHTML = featureCard(ev, reason)
        .replace(/<a class="stretched-link" href="[^"]*"/g, '<a class="stretched-link" tabindex="-1" aria-disabled="true"');
      main.querySelector('#preview-detail').innerHTML = `
        ${eventMedia(ev, 'detail__media detail__media--small')}
        <p class="preview-detail__title">${esc(ev.title)}</p>
        <p class="detail__club">by ${esc(club?.name || '')}</p>
        <dl class="facts facts--compact">
          <div class="fact">${icons.calendar}<dt>Date</dt><dd>${esc(formatDate(ev.date))}</dd></div>
          <div class="fact">${icons.clock}<dt>Time</dt><dd>${esc(formatTimeRange(ev))}</dd></div>
          <div class="fact">${icons.pin}<dt>Venue</dt><dd>${esc(ev.venue)}</dd></div>
          <div class="fact">${icons.money}<dt>Cost</dt><dd>${esc(ev.cost)}</dd></div>
          <div class="fact">${icons.bag}<dt>Bring</dt><dd>${esc(ev.bring)}</dd></div>
          <div class="fact">${icons.people}<dt>Going</dt><dd>${ev.going} going${ev.capacity ? ` · ${Math.max(0, ev.capacity - ev.going)} spots left` : ''}</dd></div>
        </dl>
        <p class="prose">${esc(ev.description)}</p>
        <span class="btn btn--primary btn--block" aria-hidden="true">RSVP · I’m going</span>`;
      const len = (form.elements.description.value || '').length;
      main.querySelector('#desc-count').textContent = `${len} / 500 characters`;
    };

    /* ---------- validation display ---------- */
    const showErrors = (errors, { all = false } = {}) => {
      ['title', 'date', 'start', 'end', 'venue', 'description', 'tags', 'capacity'].forEach((name) => {
        const msg = (all || touched.has(name)) ? errors[name] : '';
        const wrap = main.querySelector(`[data-field="${name}"]`);
        const err = main.querySelector(`#f-${name}-error`);
        const input = form.elements[name];
        if (!wrap || !err) return;
        err.hidden = !msg;
        err.innerHTML = msg ? `${icons.alert}<span>${esc(msg)}</span>` : '';
        wrap.classList.toggle('has-error', Boolean(msg));
        if (input && input.setAttribute && name !== 'tags') input.setAttribute('aria-invalid', Boolean(msg));
      });
    };
    const check = (opts) => {
      const errors = validate(readForm(form), { minCapacity });
      showErrors(errors, opts);
      // Keep the summary at the top honest: update the count, hide it when all is fixed.
      if (!summary.hidden) {
        const n = Object.keys(errors).length;
        if (n === 0) summary.hidden = true;
        else summary.querySelector('p').textContent = `${n === 1 ? 'One thing needs' : `${n} things need`} fixing before you can ${editing ? 'save' : 'publish'}. Look for the messages below each field.`;
      }
      return errors;
    };

    /* ---------- max 2 categories: disable the rest once 2 are picked ---------- */
    const tagBoxes = [...form.querySelectorAll('input[name="tags"]')];
    const limitTags = () => {
      const picked = tagBoxes.filter((b) => b.checked).length;
      tagBoxes.forEach((b) => {
        b.disabled = !b.checked && picked >= MAX_TAGS;
        b.closest('.chip').classList.toggle('is-disabled', b.disabled);
      });
      main.querySelector('#f-tags-hint').textContent = picked >= MAX_TAGS
        ? 'Two categories chosen (the maximum). Untick one to choose another.'
        : 'Pick 1 or 2. Students who chose these interests will see the event.';
    };
    limitTags();

    /* ---------- time to be confirmed ---------- */
    const tbc = form.elements.tbc;
    tbc.addEventListener('change', () => {
      form.elements.start.disabled = tbc.checked;
      form.elements.end.disabled = tbc.checked;
    });

    form.addEventListener('input', (e) => {
      if (e.target === posterInput) return; // handled by its own change event
      if (e.target.name === 'tags') { touched.add('tags'); limitTags(); }
      if (e.target.name === 'tags' || e.target.name === 'posterEffect') drawPoster();
      drawPreview();
      // Once a field has an error, re-check it as the user types so the
      // message disappears as soon as the problem is fixed.
      if (form.querySelector('.has-error')) check();
    });
    form.addEventListener('focusout', (e) => {
      const name = e.target.name;
      if (!name || name === 'tbc' || name === 'message' || name === 'posterEffect') return;
      touched.add(name);
      if (name === 'start' || name === 'end') { touched.add('start'); touched.add('end'); }
      check();
    });

    drawPoster();
    drawPreview();

    /* ---------- drafts ---------- */
    main.querySelectorAll('[data-save-draft]').forEach((btn) => btn.addEventListener('click', () => {
      store.update(KEYS.drafts, {}, (all) => { all[clubId] = readForm(form); });
      toast(poster.image
        ? 'Draft saved on this device, without the picture. Add the picture again when you publish.'
        : 'Draft saved on this device. It will be here next time you create an event.');
    }));
    if (draft) {
      toast('Your saved draft is back in the form.', {
        type: 'info', action: 'Discard',
        onAction: () => {
          store.update(KEYS.drafts, {}, (all) => { delete all[clubId]; });
          navigate('#/create', { replace: true });
        },
      });
    }

    /* ---------- submit ---------- */
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errors = check({ all: true });
      const names = Object.keys(errors);
      if (names.length) {
        summary.hidden = false;
        summary.innerHTML = `${icons.alert}<p>${names.length === 1 ? 'One thing needs' : `${names.length} things need`} fixing before you can ${editing ? 'save' : 'publish'}. Look for the messages below each field.</p>`;
        const first = form.elements[names[0] === 'tags' ? 'tags' : names[0]];
        const target = first instanceof RadioNodeList ? first[0] : first;
        (target || summary).focus();
        return;
      }
      summary.hidden = true;
      if (poster.busy) {
        toast('Your picture is still being prepared. Try again in a moment.', { type: 'info' });
        return;
      }
      const v = readForm(form);
      const fields = {
        title: v.title, date: v.date, start: v.start, end: v.end, venue: v.venue,
        cost: v.cost, bring: v.bring, description: v.description, tags: v.tags, capacity: v.capacity,
      };
      if (v.tbc) fields.timeNote = 'Time to be confirmed';
      // The choice only applies while there is a picture without its own animation.
      const effect = hasPoster() && !hasOwnMotion(poster.url) ? v.posterEffect : null;
      if (effect || raw?.posterEffect) fields.posterEffect = effect;

      const submitBtns = [...main.querySelectorAll('button[type="submit"]')];
      submitBtns.forEach((b) => { b.disabled = true; b.dataset.label = b.textContent; b.textContent = editing ? 'Sending…' : 'Publishing…'; });

      try {
        if (editing) {
          const notes = await editEvent(param, fields, v.message, poster.image);
          if (notes.length || v.message) {
            toast(`Update sent to ${plural(current.going, 'student')} who RSVP’d${notes.length ? `: ${notes.join('; ')}` : ''}.`);
          } else {
            toast('Changes saved. Nothing students need to be told about changed.', { type: 'info' });
          }
          navigate('#/dashboard');
          return;
        }

        const ev = await publishEvent(fields, clubId, poster.image);
        store.update(KEYS.drafts, {}, (all) => { delete all[clubId]; });
        showSuccess(ev);
      } catch (err) {
        console.error('Event save failed:', err);
        submitBtns.forEach((b) => { b.disabled = false; b.textContent = b.dataset.label || (editing ? 'Save and send update' : 'Publish'); });
        summary.hidden = false;
        summary.innerHTML = `${icons.alert}<p>Could not save to the server. ${esc(err.message || 'Check your connection and try again.')}</p>`;
        summary.focus();
        toast('Could not save event. Try again.', { type: 'error' });
      }
    });

    /* ---------- success screen ---------- */
    function showSuccess(raw) {
      stopMotion();
      const ev = getEvent(raw.id);
      const url = appLink(`#/event/${ev.id}`);
      const text = `${shareText(ev)}\n${url}`;
      main.innerHTML = `
        ${screenHeader({ title: 'Event published', eyebrow: club?.name || '' })}
        <div class="stack">
          <p class="notice notice--success">${icons.check}<span><strong>${esc(ev.title)}</strong> is live. Students who picked ${esc(ev.tags.join(' or '))} will see it in “This week for you” if it is within 7 days.</span></p>
          ${eventCard(ev)}
          <h2 class="section-title">Tell people about it</h2>
          <a class="btn btn--whatsapp btn--block btn--lg" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${icons.whatsapp}Share to WhatsApp</a>
          <button type="button" class="btn btn--secondary btn--block" id="copy-link">${icons.link}Copy link</button>
          <div class="action-row">
            <a class="btn btn--text" href="#/dashboard">Go to dashboard</a>
            <button type="button" class="btn btn--text" id="create-another">Create another</button>
          </div>
        </div>`;
      main.querySelector('.screen-title').focus();
      toast('Event published.');
      main.querySelector('#copy-link').addEventListener('click', () => copyText(text, 'Link copied. Paste it into WhatsApp or Instagram.'));
      main.querySelector('#create-another').addEventListener('click', () => navigate('#/create', { replace: true }));
    }

    return () => {
      stopListening();
      stopMotion();
      if (poster.ownUrl) URL.revokeObjectURL(poster.ownUrl);
    };
  },
};
