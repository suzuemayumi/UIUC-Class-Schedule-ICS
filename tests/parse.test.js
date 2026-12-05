// Run with: node tests/parse.test.js
// Every schedule here is made up (see samples/make_sample_pdf.py).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../schedule.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'samples', f), 'utf8');
const fixture = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const byCrn = r => Object.fromEntries(r.sections.map(s => [s.crn, s]));

function checkSampleSchedule(r, label) {
  const c = byCrn(r);
  assert.strictEqual(r.sections.length, 6, label + ': six classes');
  assert.strictEqual(c['48213'].code, 'PHYS 287', label);
  assert.strictEqual(c['48213'].section, 'AL1', label);
  assert.strictEqual(c['48213'].title, 'Ocean Acoustics', label);
  assert.strictEqual(c['48213'].instructor, 'Lindqvist, Mara', label);
  assert.deepStrictEqual(c['48213'].meetings[0].days, [1, 3, 5], label);
  assert.deepStrictEqual(c['48213'].meetings[0].start, { h: 9, m: 0 }, label);
  assert.strictEqual(c['48213'].meetings[0].building, 'Loomis Laboratory', label);
  assert.strictEqual(c['48213'].meetings[0].room, '141', label);
  assert.strictEqual(c['59902'].instructor, 'Okafor, Bea; Tran, Will', label + ': two instructors');
  assert.deepStrictEqual(c['59902'].meetings[0].end, { h: 13, m: 45 }, label);
  assert.strictEqual(c['37418'].meetings.length, 2, label + ': two meeting times');
  assert.strictEqual(c['37418'].meetings[1].building, 'Electrical & Computer Eng Bldg', label);
  assert.strictEqual(c['37418'].meetings[1].room, '1015', label);
  assert.strictEqual(c['70455'].title, 'History of Board Games', label + ': no stray text in titles');
  assert.ok(c['70455'].noTimes, label + ': online class left out');
  assert.strictEqual(c['66310'].meetings[0].startDate.m, 3, label + ': second 8 weeks starts in March');
  assert.deepStrictEqual(c['66310'].meetings[0].start, { h: 7, m: 0 }, label);
  assert.strictEqual(C.buildICS(r.sections, {}).count, 6, label + ': six weekly events');
  assert.ok(!JSON.stringify(r.sections).includes('Sample Student'), label + ': student name not picked up');
}

// 1. The schedule PDF, read by PDF.js (narrow columns, so room names wrap; spills onto page 2)
checkSampleSchedule(C.parse({ text: C.pdfPagesToText(fixture('sample-schedule-pdf-text.json')) }), 'sample PDF');

// 2. A PDF whose header row sits right on top of the first class
const tight = C.parse({ text: C.pdfPagesToText(fixture('tight-header-pdf-text.json')) });
assert.strictEqual(tight.sections[0].crn, '48213', 'first class kept under a tight header');
checkSampleSchedule(tight, 'tight-header PDF');

// 3. Text as it comes out of the real PDF ("09 : 00 AM", tabs between cells)
checkSampleSchedule(C.parse({ text: read('pdf-extracted-text.txt') }), 'extracted text');

// 4. Text copied from a PDF viewer and pasted
checkSampleSchedule(C.parse({ text: read('view-class-schedules-paste.txt') }), 'pasted text');

// 5. Times split, wrapped, sharing a line with the days, or with invisible characters
const one = `Ocean Acoustics PHYS 287 AL1 4.0 48213 01/19/2027 - 05/05/2027
Tuesday, Thursday
02:00 PM - 03:15 PM
Urbana-Champaign, Loomis Laboratory, 141`;
for (const variant of [one,
  one.replace('02:00 PM - 03:15 PM', '02 : 00 PM - 03 : 15 PM'),
  one.replace('02:00 PM - 03:15 PM', '02:00 PM\t-\t03:15 PM'),
  one.replace('02:00 PM - 03:15 PM', '02:00 PM -\n03:15 PM'),
  one.replace('Tuesday, Thursday\n02:00 PM', 'Tuesday, Thursday 02:00 PM'),
  one.replace('Tuesday, Thursday', 'Tuesday,\tThursday'),
  one.replace('02:00 PM', '0​2:00 PM')]) {
  const m = C.parse({ text: variant }).sections[0].meetings[0];
  assert.deepStrictEqual([m.days, m.start, m.end], [[2, 4], { h: 14, m: 0 }, { h: 15, m: 15 }], JSON.stringify(variant));
}

// 6. Breaks are skipped
const ics = C.buildICS(C.parse({ text: read('view-class-schedules-paste.txt') }).sections, {}).ics;
assert.ok(ics.includes('BYDAY=MO,WE,FR;UNTIL=20270506T055959Z'));
assert.ok(ics.includes('EXDATE;TZID=America/Chicago:20270315T090000,20270317T090000,20270319T090000'), 'spring break skipped');

// 7. The class list from the View Class Schedules page has no times: point people to the PDF
const list = C.parse({ text: 'PHYS 287, AL1\tOcean Acoustics\t4\t48213\tLecture\tStandard Letter\tFull Term\t11/02/2026\tRegistered\t**Web Registered**' });
assert.ok(list.wrongPage);
assert.ok(/PDF/.test(list.notes[0]));

// 8. The older Banner 9 "Schedule Details" layout still works
const details = C.parse({ text: read('schedule-details-paste.txt') });
assert.strictEqual(details.sections.length, 7);
assert.deepStrictEqual(details.sections[0].meetings[0].days, [1, 3, 5], 'per-day rows merged');
assert.strictEqual(details.sections.find(s => s.crn === '61875').include, false, 'dropped class unticked');

console.log('all tests passed');
