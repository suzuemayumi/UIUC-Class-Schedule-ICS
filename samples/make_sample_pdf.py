#!/usr/bin/env python3
"""Make a made-up schedule PDF shaped like the one from Self-Service → View Class Schedules.

    python3 samples/make_sample_pdf.py samples/sample-schedule.pdf          # narrow columns, wrapped rooms
    python3 samples/make_sample_pdf.py out.pdf --tight                      # header row right on top of the first class

Every class, instructor and CRN here is invented. Needs: pip install reportlab
"""
import sys
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors

FULL = "01/19/2027 - 05/05/2027"
# title, course details, credit hours, CRN, meetings [(dates, days, time, building, room)], instructors
CLASSES = [
    ("Ocean Acoustics", "PHYS 287 AL1", "4.0", "48213",
     [(FULL, "Monday, Wednesday, Friday", "09 : 00 AM - 09 : 50 AM", "Loomis Laboratory", "141")], ["Lindqvist, Mara"]),
    ("Ocean Acoustics", "PHYS 287 ADC", "0.0", "48230",
     [(FULL, "Wednesday", "03 : 00 PM - 03 : 50 PM", "Loomis Laboratory", "222")], []),
    ("Data Stories with Python", "STAT 233 AL2", "3.0", "59902",
     [(FULL, "Tuesday, Thursday", "12 : 30 PM - 01 : 45 PM", "Lincoln Hall", "1000")], ["Okafor, Bea", "Tran, Will"]),
    ("Robot Kitchen Lab", "ECE 196 AB1", "3.0", "37418",
     [(FULL, "Tuesday", "10 : 00 AM - 10 : 50 AM", "Electrical & Computer Eng Bldg", "1013"),
      (FULL, "Thursday", "02 : 00 PM - 04 : 50 PM", "Electrical & Computer Eng Bldg", "1015")], ["Vasquez, Rosa"]),
    ("History of Board Games", "HIST 142 ONL", "3.0", "70455",
     [(FULL, None, None, None, None)], ["Brennan, Oscar"]),
    ("Mindful Running", "KIN 118 B", "1.0", "66310",
     [("03/22/2027 - 05/05/2027", "Monday, Wednesday", "07 : 00 AM - 07 : 50 AM", "Campus Recreation Center East", "101")], ["Haddad, Sami"]),
]


def meeting_lines(meetings, instructors):
    out = []
    for dates, days, time, bldg, room in meetings:
        out.append(dates)
        if days:
            out += [days, time, f"Urbana-Champaign, {bldg}, {room}"]
    return out + instructors


def main():
    path = sys.argv[1]
    tight = "--tight" in sys.argv
    st = getSampleStyleSheet()
    body = st["BodyText"]
    body.fontSize = 9
    body.leading = 11
    P = lambda t: Paragraph(t.replace("&", "&amp;"), body)
    head = [P("<b>%s</b>" % h) for h in ["Title", "Course Details", "Credit Hours", "CRN", "Meeting Times"]]
    rows = [[P(t), P(c), cr, crn, P("<br/>".join(meeting_lines(m, i)))]
            for t, c, cr, crn, m, i in CLASSES]
    widths = [160, 80, 70, 45, 250] if tight else [95, 50, 40, 40, 150]
    table = Table([head] + rows, colWidths=widths, repeatRows=1)
    style = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("FONTSIZE", (0, 0), (-1, -1), 9)]
    if tight:
        style += [("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 1)]
    table.setStyle(TableStyle(style))
    story = [P("<b>View Class Schedules</b>"), P("Sample Student (UIN 000000000)"), P("Spring 2027 - Urbana-Champaign"),
             Spacer(1, 420 if not tight else 330), table, Spacer(1, 30), P("Total Credit Hours: 14.0")]
    SimpleDocTemplate(path, pagesize=letter).build(story)


if __name__ == "__main__":
    main()
