/**
 * calendar.js
 * "Add to calendar": builds an .ics file (works with Apple Calendar, Outlook,
 * Google Calendar import and most phone calendars) and a Google Calendar
 * link. The app never reads the user's calendar; it only hands over a file.
 *
 * Time zone: Academic City is in Ghana (Africa/Accra), which is UTC+0 all
 * year with no daylight saving. Event times in the data are Accra times, so
 * we can write them straight out as UTC ("Z") without converting. Building
 * the strings from the data (not from a Date object) also means the result is
 * correct even if the phone is set to another time zone.
 */
import { addDays, toDate } from './utils.js';

const compactDate = (dateStr) => dateStr.replace(/-/g, '');               // 2026-12-14 -> 20261214
const compactTime = (timeStr) => timeStr.replace(':', '') + '00';         // 16:30 -> 163000
const utcStamp = (dateStr, timeStr) => `${compactDate(dateStr)}T${compactTime(timeStr)}Z`;

/** End time, assuming one hour if the event has a start but no end. */
function endTime(ev) {
  if (ev.end) return ev.end;
  const [h, m] = ev.start.split(':').map(Number);
  return `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Day after a date, as YYYYMMDD (all-day events end on the next day in iCalendar). */
function nextDay(dateStr) {
  const d = addDays(toDate(dateStr), 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/** Escapes text for an iCalendar property value (RFC 5545 section 3.3.11). */
function icsText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * iCalendar lines must not be longer than 75 bytes; longer lines are
 * "folded" by breaking them and starting the continuation with a space.
 * We fold every 60 characters, which stays under 75 bytes even with some
 * non-ASCII characters.
 */
function fold(line) {
  const parts = [];
  for (let i = 0; i < line.length; i += 60) parts.push((i ? ' ' : '') + line.slice(i, i + 60));
  return parts.join('\r\n');
}

/** Returns the text of an .ics file for one event, with a reminder. */
export function buildICS(ev, url = '') {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const description = [ev.description, ev.bring ? `Bring: ${ev.bring}` : '', ev.cost ? `Cost: ${ev.cost}` : '', url]
    .filter(Boolean).join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CampusConnect//Academic City University//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}@campusconnect.app`,
    `DTSTAMP:${stamp}`,
  ];

  if (ev.start) {
    lines.push(`DTSTART:${utcStamp(ev.date, ev.start)}`);
    lines.push(`DTEND:${utcStamp(ev.date, endTime(ev))}`);
  } else {
    // Time not confirmed yet: add it as an all-day event.
    lines.push(`DTSTART;VALUE=DATE:${compactDate(ev.date)}`);
    lines.push(`DTEND;VALUE=DATE:${nextDay(ev.date)}`);
  }

  lines.push(
    `SUMMARY:${icsText(ev.title)}`,
    `LOCATION:${icsText(ev.venue + ', Academic City University')}`,
    `DESCRIPTION:${icsText(description)}`,
  );
  if (url) lines.push(`URL:${url}`);

  // Reminder (VALARM). Timed events: 1 hour before the start.
  // All-day events have no start time, so remind at 9:00 AM on the day
  // instead (a "1 hour before" alarm would fire at 11 PM the night before).
  lines.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(ev.title)}`,
    ev.start ? 'TRIGGER:-PT1H' : 'TRIGGER:PT9H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  );

  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Starts a download of the .ics file in the browser. */
export function downloadICS(ev, url) {
  const blob = new Blob([buildICS(ev, url)], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `${ev.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'event'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

/** Google Calendar "create event" link with the details filled in. */
export function googleCalendarLink(ev, url = '') {
  const dates = ev.start
    ? `${utcStamp(ev.date, ev.start)}/${utcStamp(ev.date, endTime(ev))}`
    : `${compactDate(ev.date)}/${nextDay(ev.date)}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates,
    details: [ev.description, url].filter(Boolean).join('\n\n'),
    location: `${ev.venue}, Academic City University`,
    ctz: 'Africa/Accra',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
