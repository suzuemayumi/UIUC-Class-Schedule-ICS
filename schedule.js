/*
 * UIUC Calendar — schedule parser and .ics builder.
 *
 * Reads the "View Registration Information" page from UIUC Student Self-Service
 * (Banner 9), either as copied text or as saved/pasted HTML, and turns it into an
 * iCalendar file. Runs entirely in the browser; nothing is uploaded anywhere.
 *
 * Works in Node too (module.exports) so the parser can be tested.
 * Public domain (CC0).
 */
(function (root) {
  'use strict';

  var TZ = 'America/Chicago';
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var DAY_LETTERS = ['U', 'M', 'T', 'W', 'R', 'F', 'S'];
  var ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  // No-class days from the UIUC Senate academic calendars (senate.illinois.edu/academic_calendars).
  // Add new years here: [first day, last day, name].
  var UIUC_BREAKS = [
    ['2026-09-07', '2026-09-07', 'Labor Day'],
    ['2026-11-21', '2026-11-29', 'Fall break'],
    ['2027-01-18', '2027-01-18', 'MLK Day'],
    ['2027-03-13', '2027-03-21', 'Spring break'],
    ['2027-05-31', '2027-05-31', 'Memorial Day'],
    ['2027-06-18', '2027-06-18', 'Juneteenth'],
    ['2027-07-05', '2027-07-05', 'Independence Day'],
    ['2027-09-06', '2027-09-06', 'Labor Day'],
    ['2027-11-20', '2027-11-28', 'Fall break'],
    ['2028-01-17', '2028-01-17', 'MLK Day'],
    ['2028-03-11', '2028-03-19', 'Spring break']
  ];

  // Banner spells subjects out in the Schedule Details headers ("Computer Science 124").
  // The registration table above has the short code, so this list is only a fallback.
  var SUBJECTS = {
    'accountancy': 'ACCY', 'advertising': 'ADV', 'aerospace engineering': 'AE',
    'agricultural and consumer economics': 'ACE', 'anthropology': 'ANTH', 'architecture': 'ARCH',
    'art and design': 'ART', 'art history': 'ARTH', 'astronomy': 'ASTR', 'atmospheric sciences': 'ATMS',
    'bioengineering': 'BIOE', 'business administration': 'BADM', 'business': 'BUS', 'chemistry': 'CHEM',
    'chemical and biomolecular engineering': 'CHBE', 'chinese': 'CHIN', 'civil and environmental engineering': 'CEE',
    'communication': 'CMN', 'computer science': 'CS', 'economics': 'ECON', 'education': 'EDUC',
    'electrical and computer engineering': 'ECE', 'electrical and computer engr': 'ECE', 'engineering': 'ENG',
    'english': 'ENGL', 'finance': 'FIN', 'food science and human nutrition': 'FSHN', 'french': 'FR',
    'geography and gis': 'GGIS', 'geology': 'GEOL', 'german': 'GER', 'history': 'HIST',
    'industrial and enterprise systems engineering': 'IE', 'information sciences': 'IS', 'integrative biology': 'IB',
    'japanese': 'JAPN', 'journalism': 'JOUR', 'kinesiology': 'KIN', 'korean': 'KOR', 'linguistics': 'LING',
    'materials science and engineering': 'MSE', 'mathematics': 'MATH', 'mechanical science and engineering': 'ME',
    'molecular and cellular biology': 'MCB', 'music': 'MUS', 'natural resources and environmental sciences': 'NRES',
    'nuclear, plasma, and radiological engineering': 'NPRE', 'philosophy': 'PHIL', 'physics': 'PHYS',
    'political science': 'PS', 'psychology': 'PSYC', 'rhetoric': 'RHET', 'sociology': 'SOC', 'spanish': 'SPAN',
    'statistics': 'STAT', 'supply chain management': 'SCM', 'theoretical and applied mechanics': 'TAM'
  };

  var DATE = '(\\d{1,2})/(\\d{1,2})/(\\d{4})';
  var DATE_RANGE_RE = new RegExp(DATE + '\\s*(?:--|-|\u2013|\u2014|to)\\s*' + DATE, 'g');
  var TIME = '(\\d{1,2}):(\\d{2})\\s*([AaPp])\\.?\\s*[Mm]\\.?';
  var TIME_RANGE_RE = new RegExp(TIME + '\\s*(?:-|\u2013|\u2014|to)\\s*' + TIME);
  var DAY_WORD_RE = /\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat)s?\b/gi;
  var HEADER_RE = /^(.*?)\s*\|\s*(.+?)\s+(\d{3,4}[A-Z]?)\s+Section\s+([A-Za-z0-9]{1,6})\b(.*)$/;
  var TABLE_CODE_RE = /\b([A-Z]{2,5})\s+(\d{3,4}[A-Z]?),\s*([A-Za-z0-9]{1,6})\b/;
  var FIELD_LABELS = ['Type', 'Location', 'Building', 'Room', 'Start Date', 'End Date', 'Schedule Type', 'Instructor', 'Campus'];
  var FIELD_RE = new RegExp('\\b(' + FIELD_LABELS.join('|') + '):\\s*', 'g');

  // ---------- small helpers ----------

  function clean(s) {
    return String(s == null ? '' : s).replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[ \t]+/g, ' ').trim();
  }
  function ymd(y, m, d) { return { y: +y, m: +m, d: +d }; }
  function isoToYmd(s) { var p = s.split('-'); return ymd(p[0], p[1], p[2]); }
  function toUTC(a) { return Date.UTC(a.y, a.m - 1, a.d); }
  function fromUTC(t) { var d = new Date(t); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  function addDays(a, n) { return fromUTC(toUTC(a) + n * 86400000); }
  function weekday(a) { return new Date(toUTC(a)).getUTCDay(); }
  function cmp(a, b) { return toUTC(a) - toUTC(b); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymdStr(a) { return a.y + pad(a.m) + pad(a.d); }
  function fmtDate(a) { return a.m + '/' + a.d + '/' + a.y; }
  function to24(h, m, ap) {
    h = +h; m = +m;
    var pm = /p/i.test(ap);
    if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
    return { h: h, m: m };
  }
  function fmtTime(t) {
    var h = t.h % 12 || 12;
    return h + ':' + pad(t.m) + (t.h < 12 ? ' am' : ' pm');
  }
  function dayIndex(word) {
    var w = word.toLowerCase().slice(0, 2);
    var map = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 };
    return w in map ? map[w] : -1;
  }
  function daysFromText(s) {
    var out = [];
    var m;
    DAY_WORD_RE.lastIndex = 0;
    while ((m = DAY_WORD_RE.exec(s))) {
      var i = dayIndex(m[1]);
      if (i >= 0 && out.indexOf(i) < 0) out.push(i);
    }
    return out.sort();
  }
  function fields(s) {
    // "Type: Class Location: Urbana-Champaign Building: Siebel Center Room: 1404"
    var out = {};
    var marks = [];
    var m;
    FIELD_RE.lastIndex = 0;
    while ((m = FIELD_RE.exec(s))) marks.push({ label: m[1], start: m.index, valueStart: m.index + m[0].length });
    marks.forEach(function (mk, i) {
      var end = i + 1 < marks.length ? marks[i + 1].start : s.length;
      var v = s.slice(mk.valueStart, end).split('\n')[0].split('|')[0];
      out[mk.label.toLowerCase()] = clean(v);
    });
    return out;
  }
  function usable(v) { return v && !/^(none|tba|tbd|n\/a|arranged)$/i.test(v); }

  function subjectCode(name) {
    var n = clean(name);
    var last = n.split(' ').pop();
    if (/^[A-Z]{2,5}$/.test(last)) return last;            // "Demonstration DEMO" or plain "CS"
    var key = n.toLowerCase().replace(/&/g, ' and ').replace(/\s+/g, ' ').trim();
    return SUBJECTS[key] || n;
  }

  // ---------- HTML -> text ----------

  var BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BR|DD|DIV|DL|DT|FIELDSET|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|THEAD|TFOOT|TR|UL|CAPTION)$/;
  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|HEAD|IFRAME|OBJECT|SELECT|BUTTON|INPUT|TEXTAREA)$/;

  /* Banner draws meeting days as seven letters (S M T W T F S) with the meeting days
   * highlighted. Copied as plain text, the highlight is lost, so read it from the HTML. */
  function pillboxDays(list) {
    var lis = Array.prototype.filter.call(list.querySelectorAll('li'), function (li) {
      return /^[SMTWRF]$/.test(clean(li.textContent));
    });
    if (lis.length !== 7) return null;
    var days = [];
    lis.forEach(function (li, i) {
      var cls = (li.getAttribute('class') || '').toLowerCase();
      var on = /selected|checked|active|highlight/.test(cls) ||
        ['aria-checked', 'aria-selected', 'aria-pressed'].some(function (a) { return li.getAttribute(a) === 'true'; });
      if (!on) return;
      var named = li.getAttribute('data-name') || li.getAttribute('title') || '';
      var idx = named ? dayIndex(named) : -1;
      days.push(idx >= 0 ? idx : i);
    });
    return days;
  }

  function htmlToText(html, DOMParserImpl) {
    var P = DOMParserImpl || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!P) throw new Error('No DOMParser available');
    if (/^MIME-Version:/im.test(html.slice(0, 2000))) html = mhtmlToHtml(html);
    var doc = new P().parseFromString(html, 'text/html');
    var lists = Array.prototype.slice.call(doc.querySelectorAll('ul, ol, .ui-pillbox'));
    lists.forEach(function (el) {
      if (!el.parentNode || !doc.contains(el)) return;
      var days = pillboxDays(el);
      if (!days || !days.length) return;
      var target = (el.closest && el.closest('.ui-pillbox')) || el;
      target.parentNode.replaceChild(
        doc.createTextNode('\nDays: ' + days.map(function (d) { return DAY_NAMES[d]; }).join(',') + '\n'),
        target);
    });
    var out = [];
    (function walk(node) {
      if (node.nodeType === 3) { out.push(node.nodeValue.replace(/\s+/g, ' ')); return; }
      if (node.nodeType !== 1) return;
      var tag = node.tagName.toUpperCase();
      if (SKIP.test(tag)) return;
      var block = BLOCK.test(tag);
      if (block) out.push('\n');
      if (tag === 'TD' || tag === 'TH') out.push('\t');
      for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
      if (block) out.push('\n');
    })(doc.body || doc.documentElement);
    return out.join('').split('\n').map(function (l) { return l.replace(/^[\t ]+|[\t ]+$/g, ''); })
      .filter(Boolean).join('\n');
  }

  // Saved "Webpage, Single File" (.mhtml) -> its HTML part.
  function mhtmlToHtml(raw) {
    var i = raw.search(/Content-Type:\s*text\/html/i);
    if (i < 0) return raw;
    var part = raw.slice(i);
    var body = part.slice(part.search(/\r?\n\r?\n/) + 1);
    var boundary = (raw.match(/boundary="?([^"\r\n;]+)"?/i) || [])[1];
    if (boundary) { var end = body.indexOf('--' + boundary); if (end >= 0) body = body.slice(0, end); }
    if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(part.slice(0, 400))) {
      body = body.replace(/=\r?\n/g, '');
      var bytes = [];
      for (var k = 0; k < body.length; k++) {
        if (body[k] === '=' && /^[0-9A-F]{2}$/i.test(body.substr(k + 1, 2))) { bytes.push(parseInt(body.substr(k + 1, 2), 16)); k += 2; }
        else bytes.push(body.charCodeAt(k) & 0xff);
      }
      body = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    }
    return body;
  }

  // ---------- text -> sections ----------

  function parseText(raw) {
    var text = String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ');
    var lines = text.split('\n');
    var notes = [];

    // Registration table rows: "Data Structures	CS 225, AL1	4	31187	Lecture-Discussion	…	Registered"
    var table = {};
    var byNumSec = {};
    lines.forEach(function (line) {
      var m = line.match(TABLE_CODE_RE);
      if (!m) return;
      var after = line.slice(m.index + m[0].length);
      var crn = (after.match(/\b(\d{5})\b/) || [])[1];
      var cells = line.split('\t').map(clean);
      var codeCell = cells.findIndex(function (c) { return TABLE_CODE_RE.test(c); });
      var row = {
        code: m[1] + ' ' + m[2], subject: m[1], number: m[2], section: m[3],
        title: codeCell > 0 ? cells[codeCell - 1] : '',
        type: '', status: ''
      };
      var crnCell = crn ? cells.indexOf(crn) : -1;
      if (crnCell >= 0 && cells[crnCell + 1] && /^[A-Za-z][A-Za-z &\/-]+$/.test(cells[crnCell + 1])) row.type = cells[crnCell + 1];
      var st = line.match(/\b(Web Registered|Registered|Web Dropped|Dropped|Withdrawn|Wait ?Listed|Waitlisted|Deleted)\b/i);
      if (st) row.status = st[1];
      if (crn) table[crn] = row;
      byNumSec[m[2] + '|' + m[3].toUpperCase()] = row;
    });

    // Schedule Details headers: "Data Structures | Computer Science 225 Section AL1 | Class Begin: … | Class End: …"
    var heads = [];
    var offset = 0;
    lines.forEach(function (line) {
      var m = clean(line).match(HEADER_RE);
      if (m && !/^\s*\|/.test(line)) heads.push({ m: m, index: text.indexOf(line, offset), line: line });
      offset += line.length + 1;
    });

    var sections = [];
    heads.forEach(function (h, i) {
      var start = h.index + h.line.length;
      var end = i + 1 < heads.length ? heads[i + 1].index : text.length;
      var block = text.slice(start, end);
      var m = h.m;
      var number = m[3];
      var sectionCode = m[4].toUpperCase();
      var crn = (block.match(/\bCRN\s*:?\s*(\d{5})\b/i) || [])[1] || '';
      var row = (crn && table[crn]) || byNumSec[number + '|' + sectionCode] || null;
      var subject = row ? row.subject : subjectCode(m[2]);
      var rest = m[5] || '';
      var begin = rest.match(new RegExp('Class Begin:?\\s*' + DATE, 'i'));
      var finish = rest.match(new RegExp('Class End:?\\s*' + DATE, 'i'));

      var instr = (block.match(/\bInstructors?\s*:\s*([^\n]+)/i) || [])[1] || '';
      instr = clean(instr.replace(/\(Primary\)/gi, '').replace(/\s*;\s*$/, ''));
      var firstLines = block.split('\n').slice(0, 4).join('\n');
      var status = ((firstLines.match(/\b(Web Registered|Registered|Web Dropped|Dropped|Withdrawn|Wait ?Listed|Waitlisted|Deleted)\b/i) || [])[1]) ||
        (row && row.status) || '';

      var sec = {
        id: 's' + i,
        crn: crn || (row ? (Object.keys(table).find(function (k) { return table[k] === row; }) || '') : ''),
        subject: subject,
        number: number,
        code: subject + ' ' + number,
        section: sectionCode,
        title: clean(m[1]) || (row && row.title) || '',
        type: (row && row.type) || '',
        instructor: instr,
        status: status,
        classBegin: begin ? ymd(begin[3], begin[1], begin[2]) : null,
        classEnd: finish ? ymd(finish[3], finish[1], finish[2]) : null,
        meetings: []
      };
      sec.include = !/drop|withdr|delet/i.test(status);

      // Meetings: each starts with "01/19/2027 -- 05/05/2027"
      var ranges = [];
      var r;
      DATE_RANGE_RE.lastIndex = 0;
      while ((r = DATE_RANGE_RE.exec(block))) ranges.push(r);
      ranges.forEach(function (rg, j) {
        var chunkEnd = j + 1 < ranges.length ? ranges[j + 1].index : block.length;
        var chunk = block.slice(rg.index + rg[0].length, chunkEnd);
        var tm = chunk.match(TIME_RANGE_RE);
        var pre = tm ? chunk.slice(0, tm.index) : chunk.split(/\n(?:Instructor|CRN|No specified)/i)[0];
        var post = tm ? chunk.slice(tm.index + tm[0].length) : chunk;
        var f = fields(post);
        var mt = {
          startDate: ymd(rg[3], rg[1], rg[2]),
          endDate: ymd(rg[6], rg[4], rg[5]),
          days: daysFromText(pre),
          start: tm ? to24(tm[1], tm[2], tm[3]) : null,
          end: tm ? to24(tm[4], tm[5], tm[6]) : null,
          type: f.type && !/^class$/i.test(f.type) ? f.type : '',
          building: usable(f.building) ? f.building : '',
          room: usable(f.room) ? f.room : ''
        };
        sec.meetings.push(mt);
      });

      // Banner sometimes lists one row per weekday; merge rows that differ only by day.
      var merged = [];
      sec.meetings.forEach(function (mt) {
        var twin = merged.find(function (o) {
          return mt.start && o.start && cmp(o.startDate, mt.startDate) === 0 && cmp(o.endDate, mt.endDate) === 0 &&
            o.start.h === mt.start.h && o.start.m === mt.start.m && o.end.h === mt.end.h && o.end.m === mt.end.m &&
            o.building === mt.building && o.room === mt.room && o.type === mt.type;
        });
        if (twin) mt.days.forEach(function (d) { if (twin.days.indexOf(d) < 0) twin.days.push(d); });
        else merged.push(mt);
        if (twin) twin.days.sort();
      });
      sec.meetings = merged;
      if (!sec.type) sec.type = (merged.find(function (x) { return x.type; }) || {}).type || '';
      sections.push(sec);
    });

    if (!sections.length) {
      if (Object.keys(table).length) {
        notes.push('Found your class list, but no meeting times. Open the Schedule Details tab before copying.');
      }
    }
    sections.forEach(function (s) {
      var timed = s.meetings.filter(function (mt) { return mt.start; });
      if (!s.meetings.length || !timed.length) s.noTimes = true;
      timed.forEach(function (mt) { if (!mt.days.length) mt.needsDays = true; });
    });
    return { sections: sections, notes: notes, term: (text.match(/\b(Fall|Spring|Summer|Winter)\s+(20\d\d)\b/) || [''])[0] };
  }

  // ---------- "View Class Schedules" (Class Registration → View Class Schedules) ----------
  //
  // One class looks like this, whether copied from the page or from its PDF:
  //   Ocean Acoustics PHYS 287 AL1 4.0 48213 01/19/2027 - 05/05/2027
  //   Monday, Wednesday, Friday
  //   09:00 AM - 09:50 AM
  //   Urbana-Champaign, Loomis Laboratory, 141
  //   Lindqvist, Mara
  // Cells may also arrive tab-separated, and long titles may wrap onto the line above.

  var CLASS_ANCHOR_RE = /\b([A-Z]{2,5})\s+(\d{3})\s*,?\s+([A-Z0-9]{1,5})\s+(\d{1,2}(?:\.\d{1,2})?)\s+(\d{5})\b/g;
  var DAYS_LINE_RE = /^(?:(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat)s?[\s,&]*)+$/i;
  var LETTER_DAYS_RE = /^[MTWRFSU]{1,7}$/;
  var NAME_RE = /^[A-Z][A-Za-z'\u2019. -]{0,40},\s*[A-Z][A-Za-z'\u2019. -]{0,40}(?:\s*\((?:P|Primary)\))?$/;
  var CAMPUS_RE = /^(Urbana-Champaign|Chicago|Springfield|Online|Off Campus|Other|Global Campus)\b/i;

  function letterDays(s) {
    var map = { U: 0, M: 1, T: 2, W: 3, R: 4, F: 5, S: 6 };
    var out = [];
    s.split('').forEach(function (c) { if (c in map && out.indexOf(map[c]) < 0) out.push(map[c]); });
    return out.sort();
  }

  // PDFs often hand over a time in pieces ("02:00 PM", "-", "03:15 PM"), wrap it, or put it on
  // the same line as the days. Rejoin each date range and time range and give it its own line.
  var INVISIBLE_RE = /[\u200b-\u200d\u2060\ufeff\u00ad]/g;
  // The schedule PDF writes times as "11 : 00 AM"; close up the colon.
  function tidyTimes(s) { return s.replace(/\b(\d{1,2})[ \t]*:[ \t]*(\d{2})\b/g, '$1:$2'); }
  function separateRanges(s) {
    var T = '\\d{1,2}:\\d{2}\\s*[AaPp]\\.?\\s*[Mm]\\.?';
    var D = '\\d{1,2}/\\d{1,2}/\\d{4}';
    var DASH = '\\s*(?:--|-|\u2013|\u2014|to)\\s*';
    return s.replace(INVISIBLE_RE, '')
      .replace(new RegExp('(' + T + ')' + DASH + '(' + T + ')', 'g'), '\n$1 - $2\n')
      .replace(new RegExp('(' + T + ')[ \\t]*[\\t\\n]\\s*(' + T + ')', 'g'), '\n$1 - $2\n')
      .replace(new RegExp('(' + D + ')' + DASH + '(' + D + ')', 'g'), '\n$1 - $2\n')
      .replace(/[ \t]*\n[ \t]*/g, '\n');
  }

  function parseClassSchedules(raw) {
    var text = separateRanges(String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')); // markdown links from rich-text pastes
    var anchors = [];
    var m;
    CLASS_ANCHOR_RE.lastIndex = 0;
    while ((m = CLASS_ANCHOR_RE.exec(text))) anchors.push(m);
    if (!anchors.length) return { sections: [], notes: [] };

    var sections = [];
    var carry = []; // unclaimed lines before an anchor = (start of) its title
    var firstPre = text.slice(0, anchors[0].index).split('\n');
    carry = firstPre.slice(-1).map(clean).filter(Boolean); // same-line title before the first class

    anchors.forEach(function (a, i) {
      var segEnd = i + 1 < anchors.length ? anchors[i + 1].index : text.length;
      var seg = text.slice(a.index + a[0].length, segEnd);
      var nextPrefixStart = seg.lastIndexOf('\n') + 1;            // text on the next anchor's line
      var body = i + 1 < anchors.length ? seg.slice(0, nextPrefixStart) : seg;
      var nextPrefix = i + 1 < anchors.length ? clean(seg.slice(nextPrefixStart)) : '';
      var tokens = body.split(/[\n\t]/).map(clean).filter(Boolean);

      var sec = {
        id: 'c' + i, crn: a[5], subject: a[1], number: a[2], code: a[1] + ' ' + a[2],
        section: a[3], credits: a[4], title: '', type: '', instructor: '', status: '',
        classBegin: null, classEnd: null, meetings: [], include: true
      };
      var titleParts = carry.slice();
      var instructors = [];
      var cur = null;
      var range = null;
      var expectLocation = false;
      var buffer = [];

      function newMeeting() {
        cur = { startDate: range ? range.s : null, endDate: range ? range.e : null, days: [], start: null, end: null, type: '', building: '', room: '', campus: '' };
        sec.meetings.push(cur);
      }
      var lastWasDays = false;
      tokens.forEach(function (tok) {
        var wasDays = lastWasDays;
        lastWasDays = DAYS_LINE_RE.test(tok) || LETTER_DAYS_RE.test(tok);
        var dr = tok.match(new RegExp('^' + DATE + '\\s*(?:--|-|\u2013|\u2014|to)\\s*' + DATE + '$'));
        var tr = tok.match(new RegExp('^' + TIME_RANGE_RE.source + '$'));
        var handled = true;
        if (dr) {
          range = { s: ymd(dr[3], dr[1], dr[2]), e: ymd(dr[6], dr[4], dr[5]) };
          if (!sec.classBegin) { sec.classBegin = range.s; sec.classEnd = range.e; }
          if (cur && !cur.start && !cur.days.length) { cur.startDate = range.s; cur.endDate = range.e; } else newMeeting();
          expectLocation = false;
        } else if (DAYS_LINE_RE.test(tok) || LETTER_DAYS_RE.test(tok)) {
          var more = DAYS_LINE_RE.test(tok) ? daysFromText(tok) : letterDays(tok);
          if (cur && !cur.start && cur.days.length && wasDays) {
            more.forEach(function (d) { if (cur.days.indexOf(d) < 0) cur.days.push(d); });
            cur.days.sort();
          } else {
            if (!cur || cur.days.length || cur.start) newMeeting();
            cur.days = more;
          }
          expectLocation = false;
        } else if (tr) {
          if (!cur || cur.start) newMeeting();
          cur.start = to24(tr[1], tr[2], tr[3]);
          cur.end = to24(tr[4], tr[5], tr[6]);
          expectLocation = true;
        } else if (expectLocation || CAMPUS_RE.test(tok) && cur && !cur.building) {
          if (!cur) newMeeting();
          var parts = tok.split(/\s*,\s*/);
          if (CAMPUS_RE.test(parts[0]) && parts.length > 1) cur.campus = parts.shift();
          if (parts.length > 1) { cur.room = parts.pop(); }
          cur.building = parts.join(', ');
          if (!usable(cur.building)) cur.building = '';
          if (!usable(cur.room)) cur.room = '';
          if (/online/i.test(tok) && !cur.building) cur.type = 'Online';
          expectLocation = false;
        } else if (/^(TBA|TBD|ARR|Arranged)$/i.test(tok)) {
          expectLocation = false;
        } else if (NAME_RE.test(tok) && sec.meetings.length) {
          instructors.push(clean(tok.replace(/\((?:P|Primary)\)/, '')));
        } else if (/^(\*\*)?(Web )?(Registered|Dropped|Withdrawn|Wait ?Listed)(\*\*)?/i.test(tok)) {
          sec.status = sec.status || tok.replace(/\*/g, '').replace(/\d.*$/, '').trim();
        } else {
          handled = false;
        }
        if (handled) buffer = []; else buffer.push(tok);
      });
      // Anything after the last recognised line belongs to the next class's title.
      carry = buffer.concat(nextPrefix ? [nextPrefix] : []);
      sec.title = clean(titleParts.join(' '));
      sec.instructor = instructors.join('; ');
      sec.meetings.forEach(function (mt) {
        if (!mt.startDate && range) { mt.startDate = range.s; mt.endDate = range.e; }
      });
      sec.include = !/drop|withdr/i.test(sec.status);
      sections.push(sec);
    });

    sections.forEach(function (s) {
      var timed = s.meetings.filter(function (mt) { return mt.start; });
      if (!timed.length) s.noTimes = true;
      timed.forEach(function (mt) {
        if (!mt.days.length) mt.needsDays = true;
        if (!mt.startDate) mt.needsDates = true;
      });
    });
    return { sections: sections, notes: [], term: (text.match(/\b(Fall|Spring|Summer|Winter)\s+(20\d\d)\b/) || [''])[0] };
  }

  // ---------- schedule PDF (View Class Schedules → download in the top right) ----------
  //
  // pages: [{ height, items: [{ str, x, y, w }] }] from PDF.js getTextContent()
  // (x, y = bottom-left of each text run, in PDF units). The table's header row is
  //   Title | Course Details | Credit Hours | CRN | Meeting Times
  // Each class is read column by column, so wrapped titles and multi-line meeting
  // cells stay together, then written out in the same shape as copied text:
  //   <title>  <course details>  <credits>  <crn>
  //   <meeting times, one line per line>

  var COLS = [
    { key: 'title', re: /^Title\b/i },
    { key: 'course', re: /^Course\b/i },
    { key: 'credits', re: /^Credit\b/i },
    { key: 'crn', re: /^CRN\b/i },
    { key: 'meet', re: /^Meeting\b/i }
  ];

  function linesOf(items) {
    // Group text runs into visual lines (top-down), each sorted left to right.
    var sorted = items.slice().sort(function (a, b) { return a.top - b.top || a.x - b.x; });
    var lines = [];
    sorted.forEach(function (it) {
      var line = lines[lines.length - 1];
      if (line && Math.abs(it.top - line.top) <= Math.max(2, it.h * 0.45)) line.items.push(it);
      else lines.push({ top: it.top, items: [it] });
    });
    lines.forEach(function (l) { l.items.sort(function (a, b) { return a.x - b.x; }); });
    return lines;
  }
  function joinRuns(items) {
    // Runs close together are one phrase; a wide gap means a new cell or field.
    var out = '';
    items.forEach(function (it, i) {
      if (i) {
        var prev = items[i - 1];
        var gap = it.x - (prev.x + prev.w);
        out += gap > Math.max(8, it.h * 1.2) ? '\t' : (gap > 0.5 || !/\s$/.test(out) ? ' ' : '');
      }
      out += it.str;
    });
    return tidyTimes(clean(out.replace(/ ?\t ?/g, '\t')).replace(/ ?\t ?/g, '\t'));
  }

  // Long cells wrap in the PDF ("Urbana-Champaign, Siebel Center" / "for Comp Sci, 0220").
  // Put each wrapped piece back onto the line it belongs to.
  function meetingKind(t) {
    if (new RegExp('^' + DATE + '\\s*(?:--|-|\u2013|\u2014|to)\\s*' + DATE + '$').test(t)) return 'dates';
    if (new RegExp('^' + TIME_RANGE_RE.source + '$').test(t)) return 'time';
    if (DAYS_LINE_RE.test(t)) return 'days';
    if (/^(TBA|TBD|ARR|Arranged|Online)$/i.test(t)) return 'tba';
    if (CAMPUS_RE.test(t)) return 'location';
    if (NAME_RE.test(t)) return 'name';
    return '';
  }
  function stitchMeetingLines(lines) {
    var out = [], kinds = [];
    [].concat.apply([], lines.map(function (l) { return l.split('\t'); })).map(clean).filter(Boolean).forEach(function (t) {
      var k = meetingKind(t);
      var i = out.length - 1;
      var prevKind = i >= 0 ? kinds[i] : null;
      var openLocation = prevKind === 'location' && (out[i].match(/,/g) || []).length < 2;
      var openDays = prevKind === 'days' && /[,&]$/.test(out[i]);
      var afterTime = prevKind === 'time' && !k;  // a location that doesn't start with a campus name
      if (i >= 0 && (openDays || (openLocation && k !== 'dates' && k !== 'time' && k !== 'days') || (!k && prevKind === 'location'))) {
        out[i] += ' ' + t;
        if (openDays) kinds[i] = DAYS_LINE_RE.test(out[i]) ? 'days' : '';
      } else {
        out.push(t);
        kinds.push(afterTime ? 'location' : k);
      }
    });
    return out;
  }

  function pdfPagesToText(pages) {
    var out = [];
    var cols = null;
    pages.forEach(function (page) {
      var items = page.items.filter(function (it) { return it.str && it.str.trim(); }).map(function (it) {
        var h = it.h || 8;
        return { str: it.str.replace(INVISIBLE_RE, '').replace(/\s+/g, ' '), x: it.x, w: it.w || it.str.length * h * 0.5, h: h, top: page.height - it.y - h };
      });
      var lines = linesOf(items);

      // Find the header row (it may wrap, e.g. "Credit" over "Hours").
      var headerAt = -1;
      for (var i = 0; i < lines.length; i++) {
        var near = lines.slice(i, i + 3).filter(function (l) { return l.top - lines[i].top < 24; });
        var runs = [].concat.apply([], near.map(function (l) { return l.items; }));
        var found = COLS.map(function (c) { return runs.find(function (r) { return c.re.test(clean(r.str)); }); });
        if (found.filter(Boolean).length >= 4 && found[3]) {
          cols = COLS.map(function (c, k) { return { key: c.key, x: found[k] ? found[k].x : null }; }).filter(function (c) { return c.x != null; })
            .sort(function (a, b) { return a.x - b.x; });
          headerAt = i;
          near.forEach(function (l, k) {
            if (l.items.some(function (r) { return /^(Title|Course|Details|Credit|Hours|CRN|Meeting|Times)\b/i.test(clean(r.str)); })) headerAt = i + k;
          });
          break;
        }
      }
      if (!cols) { lines.forEach(function (l) { out.push(joinRuns(l.items)); }); return; }

      var body = lines.slice(headerAt + 1);
      var colOf = function (it) {
        var k = 0;
        for (var c = 0; c < cols.length; c++) if (it.x >= cols[c].x - 4) k = c;
        return cols[k].key;
      };
      // A class starts on the line where the CRN column holds a five-digit number.
      var starts = [];
      body.forEach(function (l, idx) {
        if (l.items.some(function (it) { return colOf(it) === 'crn' && /^\d{5}$/.test(clean(it.str)); })) starts.push(idx);
      });
      // Line spacing, to spot where the table ends (a big gap, then footer text).
      var gaps = [];
      for (var g = 1; g < body.length; g++) gaps.push(body[g].top - body[g - 1].top);
      gaps.sort(function (a, b) { return a - b; });
      var step = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 12;

      starts.forEach(function (s, n) {
        var end = n + 1 < starts.length ? starts[n + 1] : body.length;
        // Cells are top-aligned: a class runs from its CRN line to the next class's.
        var cell = { title: [], course: [], credits: [], crn: [], meet: [] };
        for (var j = s; j < end; j++) {
          if (j > s && body[j].top - body[j - 1].top > Math.max(step * 3, 30)) break; // end of table
          var byCol = {};
          body[j].items.forEach(function (it) { (byCol[colOf(it)] = byCol[colOf(it)] || []).push(it); });
          Object.keys(byCol).forEach(function (k) { cell[k].push(joinRuns(byCol[k])); });
        }
        var j1 = function (a) { return clean(a.join(' ')); };
        out.push([j1(cell.title), j1(cell.course), j1(cell.credits), j1(cell.crn)].join('\t'));
        stitchMeetingLines(cell.meet).forEach(function (t) { out.push(t); });
      });
      // Keep the term name from above the table ("Spring 2027"); it labels the calendar.
      lines.slice(0, Math.max(0, headerAt)).some(function (l) {
        var t = joinRuns(l.items).match(/\b(Fall|Spring|Summer|Winter)\s+20\d\d\b/);
        if (t && out[0] !== t[0]) out.unshift(t[0]);
        return !!t;
      });
    });
    return out.join('\n');
  }

  // Prefer the reading that finds meeting times for the most classes.
  function score(r) {
    var s = 0;
    r.sections.forEach(function (sec) {
      s += 1;
      if (sec.meetings.some(function (mt) { return mt.start && mt.days.length; })) s += 10;
    });
    return s;
  }

  function parseAny(text) {
    text = tidyTimes(String(text || '').replace(INVISIBLE_RE, ''));
    var a = parseText(text);
    var b = parseClassSchedules(text);
    var best = score(b) > score(a) ? b : a;
    if (!best.sections.length || best.sections.every(function (s) { return s.noTimes; })) {
      // The "View Registration Information" list: "CS 441, MLU  Applied Machine Learning  3  73205 …"
      if (/\b[A-Z]{2,5}\s+\d{3}[A-Z]?,\s*[A-Z0-9]{1,5}\b[^\n]*\b\d{5}\b/.test(text)) {
        best.notes = ['That\u2019s the class list, which doesn\u2019t include meeting days or times. ' +
          'Download the schedule PDF instead (the download button in the top right of your schedule in View Class Schedules) and drop it here.'];
        best.wrongPage = true;
      }
    }
    return best;
  }

  function parse(input) {
    if (input && input.html) {
      return parseAny(htmlToText(input.html, input.DOMParser));
    }
    return parseAny(input && input.text != null ? input.text : input);
  }

  // ---------- naming ----------

  // Event names. Default: "CS 100 - Computer Science Orientation".
  function eventName(sec, style) {
    var title = sec.title || '';
    switch (style) {
      case 'title-code': return title ? title + ' - ' + sec.code : sec.code;   // Computer Science Orientation - CS 100
      case 'title': return title || sec.code;                                  // Computer Science Orientation
      case 'code-section': return sec.code + ' ' + sec.section;                // CS 100 AL1
      default: return title ? sec.code + ' - ' + title : sec.code;             // CS 100 - Computer Science Orientation
    }
  }

  // ---------- .ics ----------

  function esc(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function fold(line) {
    // Fold at 75 octets (RFC 5545 §3.1), never splitting a UTF-8 character.
    var out = [];
    var cur = '';
    var bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      var code = line.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff) { ch += line[++i]; }
      var b = unescape(encodeURIComponent(ch)).length;
      if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  function stamp(t) { return t.y + pad(t.m) + pad(t.d) + 'T' + pad(t.h) + pad(t.min) + '00'; }
  function nowStamp() {
    var d = new Date();
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }

  var VTIMEZONE = [
    'BEGIN:VTIMEZONE', 'TZID:America/Chicago',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0600', 'TZOFFSETTO:-0500', 'TZNAME:CDT',
    'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0600', 'TZNAME:CST',
    'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
    'END:VTIMEZONE'
  ];

  function breakDates(list) {
    var set = {};
    (list || UIUC_BREAKS).forEach(function (b) {
      var d = isoToYmd(b[0]);
      var last = isoToYmd(b[1]);
      while (cmp(d, last) <= 0) { set[ymdStr(d)] = b[2]; d = addDays(d, 1); }
    });
    return set;
  }

  /** The dates a meeting actually happens on (after skipping breaks). */
  function occurrences(mt, skip) {
    var out = [];
    if (!mt.start || !mt.days.length) return out;
    var d = mt.startDate;
    while (cmp(d, mt.endDate) <= 0) {
      if (mt.days.indexOf(weekday(d)) >= 0 && !(skip && skip[ymdStr(d)])) out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }

  function buildICS(sections, opts) {
    opts = opts || {};
    var skip = opts.skipBreaks === false ? null : breakDates(opts.breaks);
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UIUC Calendar//Class schedule//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + esc(opts.calName || 'UIUC Classes'), 'X-WR-TIMEZONE:' + TZ
    ].concat(VTIMEZONE);
    var dtstamp = nowStamp();
    var count = 0;

    sections.forEach(function (sec) {
      if (!sec.include) return;
      sec.meetings.forEach(function (mt, k) {
        if (!mt.start || !mt.days.length) return;
        // First class day on or after the start date.
        var first = mt.startDate;
        var guard = 0;
        while (mt.days.indexOf(weekday(first)) < 0 && guard++ < 7) first = addDays(first, 1);
        if (cmp(first, mt.endDate) > 0) return;

        var name = sec.name || eventName(sec, opts.titleStyle);
        if (mt.type && sec.meetings.length > 1 && name.indexOf(mt.type) < 0) name += ' (' + mt.type + ')';
        var where = [mt.building, mt.room].filter(Boolean).join(' ');
        var desc = [
          sec.title,
          sec.code + ' section ' + sec.section + (sec.type ? ' \u2013 ' + sec.type : ''),
          sec.crn ? 'CRN ' + sec.crn : '',
          sec.instructor ? 'Instructor: ' + sec.instructor : ''
        ].filter(Boolean).join('\n');

        var startT = { y: first.y, m: first.m, d: first.d, h: mt.start.h, min: mt.start.m };
        var endT = { y: first.y, m: first.m, d: first.d, h: mt.end.h, min: mt.end.m };
        var ev = [
          'BEGIN:VEVENT',
          'UID:' + (sec.crn || sec.code.replace(/\s/g, '') + sec.section) + '-' + k + '-' + ymdStr(mt.startDate) + '@uiuc-calendar',
          'DTSTAMP:' + dtstamp,
          'SUMMARY:' + esc(name),
          'DTSTART;TZID=' + TZ + ':' + stamp(startT),
          'DTEND;TZID=' + TZ + ':' + stamp(endT)
        ];
        if (cmp(first, mt.endDate) < 0) {
          // UNTIL is in UTC: 05:59:59Z the next day is 11:59:59 pm Central (CST) on the end date.
          var until = addDays(mt.endDate, 1);
          ev.push('RRULE:FREQ=WEEKLY;WKST=SU;BYDAY=' + mt.days.map(function (d) { return ICS_DAYS[d]; }).join(',') +
            ';UNTIL=' + ymdStr(until) + 'T055959Z');
          if (skip) {
            var ex = [];
            var d = first;
            while (cmp(d, mt.endDate) <= 0) {
              if (skip[ymdStr(d)] && mt.days.indexOf(weekday(d)) >= 0) ex.push(ymdStr(d) + 'T' + pad(mt.start.h) + pad(mt.start.m) + '00');
              d = addDays(d, 1);
            }
            if (ex.length) ev.push('EXDATE;TZID=' + TZ + ':' + ex.join(','));
          }
        } else if (skip && skip[ymdStr(first)]) {
          return; // a one-off meeting that lands on a holiday
        }
        if (where) ev.push('LOCATION:' + esc(where));
        if (desc) ev.push('DESCRIPTION:' + esc(desc));
        ev.push('TRANSP:OPAQUE');
        if (opts.alarmMinutes) {
          ev.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(name),
            'TRIGGER:-PT' + (+opts.alarmMinutes) + 'M', 'END:VALARM');
        }
        ev.push('END:VEVENT');
        lines = lines.concat(ev);
        count++;
      });
    });
    lines.push('END:VCALENDAR');
    return { ics: lines.map(fold).join('\r\n') + '\r\n', count: count };
  }

  var api = {
    parse: parse, parseText: parseText, htmlToText: htmlToText, buildICS: buildICS, eventName: eventName,
    occurrences: occurrences, breakDates: breakDates, UIUC_BREAKS: UIUC_BREAKS,
    DAY_NAMES: DAY_NAMES, DAY_LETTERS: DAY_LETTERS, fmtTime: fmtTime, fmtDate: fmtDate,
    weekday: weekday, cmp: cmp, ymdStr: ymdStr, isoToYmd: isoToYmd, pdfPagesToText: pdfPagesToText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UIUCCal = api;
})(this);
