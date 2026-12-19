"""Generate a paginated A4 price offer, with no external font or network dependency."""

import io
from datetime import date
from pathlib import Path
from threading import Lock
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from reportlab.platypus.flowables import KeepTogether

from jobs import cost

ROOT = Path(__file__).resolve().parent
LOCK = Lock()
INK = "#143A33"
LINE = "#CFD6D1"
ACCENT = "#D54E24"
PAPER = "#F2F4ED"


def money(cents):
    amount = f"{cents // 100:,}".replace(",", " ")
    return amount + f",{cents % 100:02d} €"


def qty(hundredths):
    return f"{hundredths // 100},{hundredths % 100:02d}".rstrip("0").rstrip(",")


def stamp(iso):
    return date.fromisoformat(iso).strftime("%d.%m.%Y")


def build(job):
    # ReportLab's font registry is global.
    with LOCK:
        return _build(job)


def _build(job):
    for name, weight in (("Plex", "Regular"), ("PlexBold", "SemiBold")):
        if name not in pdfmetrics.getRegisteredFontNames():
            filename = ROOT / "web" / "fonts" / f"IBMPlexSans-{weight}.ttf"
            pdfmetrics.registerFont(TTFont(name, str(filename)))
    bio = io.BytesIO()
    doc = SimpleDocTemplate(
        bio,
        pagesize=A4,
        topMargin=79,
        bottomMargin=65,
        leftMargin=44,
        rightMargin=44,
        author=job["supplier"],
        title="Cenová ponuka",
    )
    w = doc.width - 12
    ref = f"CP-{job['id']:04d} / {job['revision']:02d}"

    def line_text(value):
        return " ".join(value.split())

    def para(text, size=10, bold=False, ink=INK, align=0, follow=False):
        style = ParagraphStyle(
            "p",
            fontName="PlexBold" if bold else "Plex",
            fontSize=size,
            leading=size * 1.35,
            textColor=colors.HexColor(ink),
            alignment=align,
            splitLongWords=True,
            keepWithNext=follow,
        )
        return Paragraph(escape(text).replace("\n", "<br/>"), style)

    def layout(canvas, _doc):
        canvas.saveState()
        canvas.saveState()
        canvas.translate(50, A4[1] - 32)
        canvas.scale(0.52, -0.52)
        mark = canvas.beginPath()
        mark.moveTo(1, 1)
        mark.lineTo(20, 1)
        mark.curveTo(45, 1, 45, 38, 20, 38)
        mark.lineTo(1, 38)
        mark.lineTo(1, 27)
        mark.lineTo(21, 27)
        mark.curveTo(31, 27, 31, 11, 21, 11)
        mark.lineTo(1, 11)
        mark.close()
        canvas.setFillColor(colors.HexColor(ACCENT))
        canvas.drawPath(mark, stroke=0, fill=1)
        canvas.rect(1, 15, 17, 8, stroke=0, fill=1)
        canvas.restoreState()
        canvas.setFillColor(colors.HexColor(INK))
        canvas.setFont("PlexBold", 16)
        canvas.drawString(78, A4[1] - 48, "Cenová ponuka")
        canvas.setFont("PlexBold", 11)
        canvas.drawRightString(A4[0] - 50, A4[1] - 47, ref)
        canvas.setStrokeColor(colors.HexColor(INK))
        canvas.setLineWidth(1.1)
        canvas.line(50, A4[1] - 62, A4[0] - 50, A4[1] - 62)
        canvas.setStrokeColor(colors.HexColor(LINE))
        canvas.setLineWidth(0.7)
        canvas.line(50, 52, A4[0] - 50, 52)
        canvas.setFont("Plex", 9)
        canvas.drawString(
            50,
            35,
            "Dielňa    /    " + ref + "    /    Dátum exportu " + stamp(date.today().isoformat()),
        )
        canvas.drawRightString(A4[0] - 50, 35, "Strana " + str(canvas.getPageNumber()))
        canvas.restoreState()

    def table(data, widths, head=False):
        items = Table(
            data, colWidths=widths, repeatRows=int(head), hAlign="LEFT", splitByRow=True
        )
        rules = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor(LINE)),
        ]
        if head:
            rules += [("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(INK))]
        else:
            rules += [("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(PAPER))]
        items.setStyle(TableStyle(rules))
        return items

    story = [para(line_text(job["title"]), 21, True), Spacer(1, 14)]
    fields = [
        ("Dodávateľ", line_text(job["supplier"])),
        ("Odberateľ", line_text(job["client"])),
        ("Plánovaný termín", stamp(job["due"])),
    ]
    story += [
        table(
            [[[para(k, 9), Spacer(1, 3), para(v, 10, True)] for k, v in fields]],
            [w * 0.38, w * 0.37, w * 0.25],
        ),
        Spacer(1, 24),
    ]
    labels = ["Č.", "Práca a materiál", "Množstvo", "Cena za MJ", "Spolu"]
    data = [
        [para(x, 9, True, "#FFFFFF", 0 if i < 2 else 2) for i, x in enumerate(labels)]
    ]
    for index, item in enumerate(job["lines"], 1):
        data.append(
            [
                para(f"{index:02}", 9, False, "#52695E"),
                para(line_text(item["name"])),
                para(qty(item["qty"]) + " " + item["unit"], 9, align=2),
                para(money(item["price"]), 9, align=2),
                para(money(cost(item)), 9, True, align=2),
            ]
        )
    items = table(data, [32, w - 309, 79, 87, 111], True)
    items.setStyle(TableStyle([
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8F9F5")])
    ]))
    story += [items, Spacer(1, 15)]
    breakdown_rows = []
    for label, unit in (("Práca", "h"), ("Doprava", "km"), ("Ostatné položky", "")):
        group = [entry for entry in job["lines"]
                 if (entry["unit"] if entry["unit"] in ("h", "km") else "") == unit]
        if group:
            number = qty(sum(entry["qty"] for entry in group)) + " " + unit
            title = label + (" (" + number + ")" if unit else "")
            amount = money(sum(cost(entry) for entry in group))
            breakdown_rows.append([para(title, 9), para(amount, 9, align=2)])
    groups = Table(
        breakdown_rows, colWidths=[w * 0.455 - 122, 98], hAlign="LEFT"
    )
    groups.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    breakdown = [para("Rozpis pred zľavou", 10, True), Spacer(1, 5), groups]
    summary = [
        [breakdown, para("Medzisúčet", 10),
         para(money(job["gross"]), 10, align=2)],
        ["", para("Zľava " + str(job["discount"]) + " %", 10),
         para(("- " if job["saving"] else "") + money(job["saving"]), 10, align=2)],
        ["", para("Cena spolu", 13, True), para(money(job["total"]), 13, True, align=2)],
    ]
    amounts = table(summary, [w * 0.455, w * 0.205, w * 0.34])
    amounts.setStyle(TableStyle([
        ("SPAN", (0, 0), (0, -1)),
        ("BACKGROUND", (0, 0), (0, -1), colors.white),
        ("BACKGROUND", (1, -1), (-1, -1), colors.HexColor("#E2EEE6")),
        ("LINEABOVE", (1, -1), (-1, -1), 1.1, colors.HexColor(INK)),
    ]))
    story += [
        KeepTogether(
            [
                amounts,
                Spacer(1, 12),
                para(
                    "Sumy sú uvedené v eurách podľa zadaných cien. Táto ponuka neslúži ako faktúra.",
                    9,
                ),
            ]
        )
    ]
    if job["note"]:
        story.extend(
            [
                Spacer(1, 20),
                para("Poznámka k ponuke", 11, True, follow=True),
                para(job["note"], 10),
            ]
        )
    doc.build(story, onFirstPage=layout, onLaterPages=layout)
    return bio.getvalue()
