# UIUC Calendar

Turn your UIUC class schedule into a calendar file (`.ics`) for Google Calendar, Apple Calendar or Outlook.

This replaces the old uiuccalendar.appspot.com, which stopped working when Student Self-Service changed its schedule pages.

It's one static page with no build step and no server. Your schedule is read and the calendar file is built inside your browser tab. Nothing is uploaded.

## Using it

1. Sign in to [Student Self-Service](https://apps.uillinois.edu/selfservice), then go to **Student Services → Class Registration → View Class Schedules** and pick your term.
2. Select the whole page (Ctrl+A / ⌘A), copy it, and paste it into the box. Text copied from the schedule PDF works too.
3. Check the week preview, untick or rename anything, and click **Download calendar file**.
4. Import the file into your calendar. In Google Calendar that's Settings → Import & export.

Each class becomes one weekly repeating event with the room, CRN and instructor. University breaks and no-class holidays are skipped.

## What it reads

The main input is the **View Class Schedules** page, where each class looks like this:

```
HCI Applied to Games and Educ CS 498 HCU 3.0 31599 01/19/2027 - 05/05/2027
Tuesday, Thursday
02:00 PM - 03:15 PM
Urbana-Champaign, Siebel Center for Comp Sci, 0220
Kao, Dominic
```

It also reads the Banner 9 **View Registration Information → Schedule Details** tab, as copied text or as a saved web page dropped onto the box. The class list at the top of View Registration Information has no days or times, so if someone pastes only that, the page tells them which page to use instead.

## Putting it on GitHub Pages

1. Create a new repository on GitHub and push these files to it (or upload them with **Add file → Upload files**).
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, set Source to **Deploy from a branch**, then pick `main` and `/ (root)`, and click **Save**.
4. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`.

## Files

- `index.html`: the page (layout, styles and interface)
- `schedule.js`: the parser and `.ics` builder. It also runs in Node for testing.
- `samples/`: example pastes in both formats (made-up schedules)
- `tests/parse.test.js`: run with `node tests/parse.test.js`

## Updating break dates

The no-class days are listed at the top of `schedule.js` in `UIUC_BREAKS`, taken from the [Senate academic calendars](https://senate.illinois.edu/academic_calendars/2026-2027ac.pdf). They're filled in through spring 2028. Add each new academic year as a row:

```js
['2028-09-04', '2028-09-04', 'Labor Day'],
```

The default dates in `index.html` (`defaultTermDates`) are only used when a pasted class has no dates.

## If Self-Service changes again

Paste the new page into `samples/`, add a case to `tests/parse.test.js`, and adjust `parseClassSchedules` in `schedule.js`. It reads the page line by line: a course line (subject, number, section, credits, CRN, dates), then day, time, location and instructor lines.

Not affiliated with the University of Illinois. Public domain (CC0).
