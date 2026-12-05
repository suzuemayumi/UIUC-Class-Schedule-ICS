import sys
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
narrow = len(sys.argv) > 2
st = getSampleStyleSheet(); body = st['BodyText']; body.fontSize = 9; body.leading = 11
P = lambda t: Paragraph(t, body)
loc = lambda b, r: f"Urbana-Champaign, {b}, {r}"
def meet(*ms, instr=None):
    out = []
    for d, days, t, l in ms:
        out += [d, days, t, l] if days else [d, l]
    if instr: out.append(instr)
    return P('<br/>'.join(x for x in out if x))
R = "01/19/2027 - 05/05/2027"
rows = [
 ["HCI Applied to Games and Educ", "CS 498 HCU", "3.0", "31599", meet((R, "Tuesday, Thursday", "02:00 PM - 03:15 PM", loc("Siebel Center for Comp Sci", "0220")), instr="Kao, Dominic")],
 ["Statistics and Probability I", "STAT 400 AL1", "4.0", "52117", meet((R, "Monday, Wednesday, Friday", "10:00 AM - 10:50 AM", loc("Lincoln Hall", "1092")), instr="Stepanov, Alexei")],
 ["Statistics and Probability I", "STAT 400 AD4", "0.0", "52130", meet((R, "Thursday", "03:00 PM - 03:50 PM", loc("Altgeld Hall", "147")))],
 ["Applied Machine Learning", "CS 441 MLU", "3.0", "73205", meet((R, None, None, "Online"), instr="Hoiem, Derek")],
 ["Introduction to Electronics", "ECE 110 AB2", "3.0", "36402", meet((R, "Tuesday, Thursday", "09:30 AM - 10:50 AM", loc("Electrical & Computer Eng Bldg", "1002")), (R, "Wednesday", "02:00 PM - 04:50 PM", loc("Electrical & Computer Eng Bldg", "1001")), instr="Schmitz, Christopher")],
 ["Writing and Research", "RHET 105 C4", "4.0", "52310", meet((R, "Monday, Wednesday, Friday", "11:00 AM - 11:50 AM", loc("English Building", "108")), instr="Patel, Meera")],
 ["Tech and Advertising Campaigns", "CS 468 B", "2.0", "70696", meet(("03/22/2027 - 05/05/2027", "Tuesday, Thursday", "11:00 AM - 12:50 PM", loc("Gregory Hall", "31")), instr="Maslowska, Ewa")],
]
widths = [130, 70, 45, 45, 250] if not narrow else [95, 50, 40, 40, 150]
data = [["Title", "Course Details", "Credit Hours", "CRN", "Meeting Times"]] + [[P(r[0]), P(r[1]), r[2], r[3], r[4]] for r in rows]
if not narrow: data[0] = [P("<b>%s</b>" % h) for h in data[0]]
else: data[0] = [P("<b>%s</b>" % h) for h in data[0]]
t = Table(data, colWidths=widths, repeatRows=1)
t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'), ('GRID', (0, 0), (-1, -1), 0.5, colors.grey), ('FONTSIZE', (0, 0), (-1, -1), 9)]))
story = [P("<b>View Class Schedules</b>"), P("Jane Q Student (UIN 654321987)"), P("Spring 2027 - Urbana-Champaign"), Spacer(1, 330 if not narrow else 420), t, Spacer(1, 30), P("Total Credit Hours: 19.0"), P("Printed 12/04/2026 11:32 PM")]
SimpleDocTemplate(sys.argv[1], pagesize=letter).build(story)
