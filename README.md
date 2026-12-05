# UIUC Calendar

Turn your UIUC class schedule PDF into a calendar file (`.ics`) for Google Calendar, Apple Calendar or Outlook.

This replaces the old uiuccalendar.appspot.com, which stopped working when Student Self-Service changed its schedule pages.

It's a static page with no build step and no server. The PDF is read and the calendar file is built inside the student's browser tab. Nothing is uploaded.

## Using it

1. Sign in to [Student Self-Service](https://apps.uillinois.edu/selfservice), then go to **Student Services → Class Registration → View Class Schedules** and click the schedule for your term.
2. Download the schedule as a PDF with the button in the top right.
3. Drop the PDF onto the page (or click **Choose PDF**).
4. Check the week preview, untick or rename anything, and click **Download calendar file**.
5. Import the file into your calendar. In Google Calendar that's Settings → Import & export.

Each class becomes one weekly repeating event with the room, CRN and instructor. University breaks and no-class holidays are skipped. Online and TBA classes are listed but left out of the calendar, since they have no set time.

## How the PDF is read

The schedule PDF has a table with these headers:

| Title | Course Details | Credit Hours | CRN | Meeting Times |
| ----- | -------------- | ------------ | --- | ------------- |

[PDF.js](https://mozilla.github.io/pdf.js/) (bundled in `vendor/pdfjs`) pulls out each piece of text with its position. `pdfPagesToText` in `schedule.js` finds the header row, sorts the text into those five columns, and starts a new class at each CRN. Long cells that wrap onto a second line (like "Urbana-Champaign, Electrical & / Computer Eng Bldg, 1013") are joined back together. Each class comes out like this and is then parsed:

```
Ocean Acoustics   PHYS 287 AL1   4.0   48213
01/19/2027 - 05/05/2027
Monday, Wednesday, Friday
09 : 00 AM - 09 : 50 AM
Urbana-Champaign, Loomis Laboratory, 141
Lindqvist, Mara
```

Times come out of the PDF as "09 : 00 AM"; the parser closes up the colon. Students can also paste that text into **Or paste the text instead**. If someone pastes the class list from the View Class Schedules page itself (`CS 441, MLU  Applied Machine Learning  3  73205 …`), the page tells them to download the PDF, because that list has no days, times or rooms.

## Files

- `index.html`: the page (layout, styles and interface)
- `schedule.js`: reads the PDF text and builds the `.ics` file. It also runs in Node for testing.
- `vendor/pdfjs/`: PDF.js, Apache-2.0 licensed
- `samples/`: a made-up schedule PDF (`make_sample_pdf.py` generates it) and example text. Every class, instructor and CRN in them is invented.
- `tests/parse.test.js`: run with `node tests/parse.test.js`

## Keeping it up to date

**Break dates.** The no-class days are listed at the top of `schedule.js` in `UIUC_BREAKS`, taken from the [Senate academic calendars](https://senate.illinois.edu/academic_calendars/2026-2027ac.pdf). They're filled in through spring 2028. Add each new academic year as a row:

```js
['2028-09-04', '2028-09-04', 'Labor Day'],
```

**If the PDF changes.** The sample PDF is generated to match the real one's table, but it isn't a real Self-Service PDF. If a real PDF doesn't read correctly, paste its text (from the "Or paste the text instead" box after dropping it) into a new file in `samples/`, add a case to `tests/parse.test.js`, and adjust `pdfPagesToText` or `parseClassSchedules` in `schedule.js`.

Not affiliated with the University of Illinois. Public domain (CC0), except `vendor/pdfjs` (Apache-2.0).
