// Run with: node tests/parse.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../schedule.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'samples', f), 'utf8');

// View Class Schedules (the main way in)
let r = C.parse({ text: read('view-class-schedules-paste.txt') });
const byCrn = Object.fromEntries(r.sections.map(s => [s.crn, s]));
assert.strictEqual(r.sections.length, 6);
assert.strictEqual(byCrn['31599'].code, 'CS 498');
assert.strictEqual(byCrn['31599'].section, 'HCU');
assert.strictEqual(byCrn['31599'].title, 'HCI Applied to Games and Educ');
assert.strictEqual(byCrn['31599'].instructor, 'Kao, Dominic');
assert.deepStrictEqual(byCrn['31599'].meetings[0].days, [2, 4]);
assert.strictEqual(byCrn['31599'].meetings[0].building, 'Siebel Center for Comp Sci');
assert.strictEqual(byCrn['31599'].meetings[0].room, '0220');
assert.strictEqual(byCrn['52117'].title, 'Statistics and Probability I');
assert.ok(byCrn['73205'].noTimes, 'online class has no times');
assert.strictEqual(byCrn['36402'].meetings.length, 2, 'two meeting patterns');
assert.strictEqual(byCrn['61111'].meetings[0].startDate.m, 3, 'second-half class keeps its own dates');

let ics = C.buildICS(r.sections, {}).ics;
assert.ok(ics.includes('RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=TU,TH;UNTIL=20270506T055959Z'));
assert.ok(ics.includes('EXDATE;TZID=America/Chicago:20270316T140000,20270318T140000'), 'spring break skipped');

// Text read out of the schedule PDF (samples/sample-schedule.pdf, via PDF.js)
const pdfPages = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-schedule-pdf-text.json'), 'utf8'));
r = C.parse({ text: C.pdfPagesToText(pdfPages) });
const pdf = Object.fromEntries(r.sections.map(s => [s.crn, s]));
assert.strictEqual(r.sections.length, 7);
assert.strictEqual(r.term, 'Spring 2027');
assert.strictEqual(pdf['31599'].title, 'HCI Applied to Games and Educ');
assert.strictEqual(pdf['31599'].meetings[0].building, 'Siebel Center for Comp Sci', 'wrapped room line rejoined');
assert.strictEqual(pdf['31599'].meetings[0].room, '0220');
assert.strictEqual(pdf['73205'].title, 'Applied Machine Learning', 'no stray text in titles');
assert.ok(pdf['73205'].noTimes);
assert.strictEqual(pdf['36402'].meetings.length, 2);
assert.strictEqual(pdf['70696'].meetings[0].startDate.m, 3, 'class on the second page, second 8 weeks');
assert.ok(!JSON.stringify(r.sections).includes('Jane'), 'student name is not picked up');

// View Registration Information list alone has no times
r = C.parse({ text: 'CS 441, MLU\tApplied Machine Learning\t3\t73205\tOnline\tStandard Letter\tFull Term\t11/02/2026\tRegistered\t**Web Registered**11/02/2026' });
assert.ok(r.wrongPage);

// Banner 9 "Schedule Details" text still works as a fallback
r = C.parse({ text: read('schedule-details-paste.txt') });
assert.strictEqual(r.sections.length, 7);
assert.deepStrictEqual(r.sections[0].meetings[0].days, [1, 3, 5], 'per-day rows merged');
assert.strictEqual(r.sections.find(s => s.crn === '61875').include, false, 'dropped class unticked');

console.log('all tests passed');
