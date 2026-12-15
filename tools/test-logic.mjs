/**
 * test-logic.mjs
 * Quick checks for the non-visual logic: timetable clash check,
 * recommendations, calendar file and form validation.
 * Run from the project root:   node tools/test-logic.mjs
 * No test framework needed; it exits with code 1 if any check fails.
 */
import { readFileSync } from 'node:fs';
import { clashes, recommend, thisWeek } from '../js/recommend.js';
import { buildICS, googleCalendarLink } from '../js/calendar.js';
import { setData, getEvents } from '../js/data.js';
import { validate } from '../js/screens/create.js';
import { fitPoster, posterFileError } from '../js/components/posterUpload.js';
import { motionKey } from '../js/components/posterMotion.js';

let failed = 0;
function check(name, condition) {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}`);
  if (!condition) failed++;
}

setData(JSON.parse(readFileSync(new URL('../sample-data.json', import.meta.url))));
const events = getEvents();
const byId = (id) => events.find((e) => e.id === id);
const at = new Date(2026, 11, 11, 9, 0); // Friday 11 Dec 2026, 9:00

/* ---- clash check ---- */
// e04 Intro to UX Design: Wed 16 Dec, 16:00 to 17:30
check('clashes with a busy slot in the middle', clashes(byId('e04'), ['Wed-16']));
check('clashes with the slot it runs into (17:00)', clashes(byId('e04'), ['Wed-17']));
check('no clash with the slot that ends as it starts (15:00)', !clashes(byId('e04'), ['Wed-15']));
check('no clash on another day', !clashes(byId('e04'), ['Mon-16']));
check('time-to-be-confirmed event is never a clash', !clashes(byId('e02'), ['Fri-8', 'Fri-9']));
check('weekend event is never a clash', !clashes(byId('e15'), ['Mon-18', 'Fri-18'])); // Sun 20 Dec

/* ---- this week ---- */
const week = thisWeek(events, at).map((e) => e.id);
check('this week includes Wed 16 Dec', week.includes('e01'));
check('this week excludes Sun 20 Dec (9 days away)', !week.includes('e15'));

/* ---- recommendations ---- */
const tech = recommend(events, { interests: ['Tech'], busy: [], follows: [] }, { at });
check('Tech interest recommends Intro to UX Design', tech.items.some((i) => i.event.id === 'e04'));
check('reason label mentions the interest or the real number going', tech.items.filter((i) => i.kind !== 'new').every((i) => /Tech/.test(i.reason) || i.reason === `Popular: ${i.event.going} going`));
const arts = recommend(events, { interests: ['Arts', 'Music', 'Tech', 'Career', 'Sports'], busy: [], follows: [] }, { at });
check('no invented "friends" label', [...tech.items, ...arts.items].every((i) => !/friend/i.test(i.reason)));
check('"Popular" only from 30 going', arts.items.filter((i) => i.kind === 'popular').every((i) => i.event.going >= 30) && arts.items.some((i) => i.kind === 'popular'));
check('exactly one "Try something new" pick', tech.items.filter((i) => i.kind === 'new').length === 1);
check('"Try something new" is not a Tech event', !tech.items.find((i) => i.kind === 'new').event.tags.includes('Tech'));
check('at most 6 items (5 + 1 new)', tech.items.length <= 6);

const busy = recommend(events, { interests: ['Tech'], busy: ['Wed-16'], follows: [] }, { at });
check('busy Wednesday 16:00 hides Intro to UX Design', !busy.items.some((i) => i.event.id === 'e04'));
check('hidden count reported', busy.hiddenByClash >= 1);

const follow = recommend(events, { interests: [], busy: [], follows: ['enterprise'] }, { at });
check('followed club gets "From a club you follow"', follow.items.some((i) => i.event.clubId === 'enterprise' && i.kind === 'follow'));

const skipped = recommend(events, {}, { at });
check('skipped set-up shows popular events', skipped.items.length > 0 && skipped.items.every((i) => i.kind === 'popular'));

/* ---- calendar ---- */
const ics = buildICS(byId('e01'), 'https://example.org/#/event/e01');
check('ICS has start in UTC (Accra = UTC+0)', ics.includes('DTSTART:20261216T163000Z'));
check('ICS has 1-hour reminder', ics.includes('BEGIN:VALARM') && ics.includes('TRIGGER:-PT1H'));
check('ICS uses CRLF line endings', ics.includes('\r\n') && !/[^\r]\n/.test(ics));
check('ICS lines are at most 75 characters', ics.split('\r\n').every((l) => l.length <= 75));
const icsTbc = buildICS(byId('e02'));
check('TBC event becomes an all-day event', icsTbc.includes('DTSTART;VALUE=DATE:20261225') && icsTbc.includes('DTEND;VALUE=DATE:20261226'));
check('Google link has dates', googleCalendarLink(byId('e01')).includes('dates=20261216T163000Z%2F20261216T183000Z'));

/* ---- create-event validation ---- */
const good = { title: 'Code night', date: '2026-12-20', start: '17:00', end: '19:00', tbc: false, venue: 'Lab 2', description: 'Bring a laptop and code with us.', tags: ['Tech'], capacity: 30 };
const opts = { today: '2026-12-11', nowTime: at };
check('valid form has no errors', Object.keys(validate(good, opts)).length === 0);
check('missing title', validate({ ...good, title: '' }, opts).title);
check('past date', validate({ ...good, date: '2026-12-10' }, opts).date);
check('end before start', validate({ ...good, end: '16:00' }, opts).end);
check('end equal to start', validate({ ...good, end: '17:00' }, opts).end);
check('start already passed today', validate({ ...good, date: '2026-12-11', start: '08:00', end: '10:00' }, opts).start);
check('time TBC skips time checks', !validate({ ...good, tbc: true, start: null, end: null }, opts).start);
check('three categories rejected', validate({ ...good, tags: ['Tech', 'Arts', 'Music'] }, opts).tags);
check('no categories rejected', validate({ ...good, tags: [] }, opts).tags);
check('capacity below RSVPs rejected', validate({ ...good, capacity: 5 }, { ...opts, minCapacity: 10 }).capacity);

/* ---- uploaded posters ---- */
check('poster-shaped picture fills the frame', fitPoster(1600, 2060).crop);
check('A4 flyer is shown whole', !fitPoster(2480, 3508).crop);
const wide = fitPoster(1920, 1080);
check('landscape picture is shown whole', !wide.crop && wide.picture.w <= 800.01 && wide.picture.h <= 1030.01 && wide.picture.y > 0);
check('square picture is shown whole', !fitPoster(1080, 1080).crop);
check('GIF is refused with advice', /still picture/.test(posterFileError({ type: 'image/gif', size: 10 })));
check('SVG is refused', posterFileError({ type: 'image/svg+xml', size: 10 }));
check('JPG is accepted', !posterFileError({ type: 'image/jpeg', size: 10 }));
check('uploaded poster uses the chosen effect', motionKey({ poster: 'blob:x', posterEffect: 'lights' }) === 'effect:lights');
check('unknown effect is ignored', motionKey({ poster: 'blob:x', posterEffect: 'constructor' }) === '');
check('no picture means no effect', motionKey({ posterEffect: 'rain' }) === '');
check('designed poster keeps its own animation', motionKey({ poster: 'posters/open-mic-night.png', posterEffect: 'rain' }) === 'posters/open-mic-night.png');

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
