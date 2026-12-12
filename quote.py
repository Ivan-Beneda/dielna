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

    def para(text, size=10, bold=False, ink=INK, align=0):
        style = ParagraphStyle(
            "p",
            fontName="PlexBold" if bold else "Plex",
            fontSize=size,
            leading=size * 1.35,
            textColor=colors.HexColor(ink),
            alignment=align,
            splitLongWords=True,
        )
        return Paragraph(escape(text).replace("\n", "<br/>"), style)

    def layout(canvas, _doc):
        canvas.saveState()
        canvas.setFillColor(colors.HexColor(INK))
        canvas.setFont("PlexBold", 16)
        canvas.drawString(50, A4[1] - 49, "Cenová ponuka")
        canvas.setFont("PlexBold", 11)
        canvas.drawRightString(A4[0] - 50, A4[1] - 48, ref)
        canvas.setStrokeColor(colors.HexColor(ACCENT))
        canvas.setLineWidth(1.7)
        canvas.line(50, A4[1] - 60, A4[0] - 50, A4[1] - 60)
        canvas.setStrokeColor(colors.HexColor(LINE))
        canvas.setLineWidth(0.7)
        canvas.line(50, 52, A4[0] - 50, 52)
        canvas.setFont("Plex", 9)
        canvas.drawString(
            50,
            35,
            "Dielňa    /    Cenová ponuka    /    " + stamp(date.today().isoformat()),
        )
        canvas.drawRightString(A4[0] - 50, 35, str(canvas.getPageNumber()))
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

    story = [para(job["title"], 23, True), Spacer(1, 16)]
    fields = [
        ("Dodávateľ", job["supplier"]),
        ("Odberateľ", job["client"]),
        ("Plánovaný termín", stamp(job["due"])),
    ]
    story += [
        table(
            [[[para(k, 9), Spacer(1, 3), para(v, 10, True)] for k, v in fields]],
            [w * 0.38, w * 0.37, w * 0.25],
        ),
        Spacer(1, 24),
    ]
    labels = ["Práca a materiál", "Množstvo", "Cena za MJ", "Spolu"]
    data = [
        [para(x, 9, True, "#FFFFFF", 0 if i == 0 else 2) for i, x in enumerate(labels)]
    ]
    for item in job["lines"]:
        data.append(
            [
                para(item["name"]),
                para(qty(item["qty"]) + " " + item["unit"], 9, align=2),
                para(money(item["price"]), 9, align=2),
                para(money(cost(item)), 9, True, align=2),
            ]
        )
    story += [table(data, [w - 289, 82, 92, 115], True), Spacer(1, 14)]
    summary = [
        [para("Medzisúčet"), para(money(job["gross"]), align=2)],
        [
            para("Zľava " + str(job["discount"]) + " %"),
            para("− " + money(job["saving"]), align=2),
        ],
        [para("Cena spolu", 14, True), para(money(job["total"]), 14, True, align=2)],
    ]
    story += [
        KeepTogether(
            [
                table(summary, [w * 0.60, w * 0.40]),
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
                para("Poznámka k ponuke", 11, True),
                Spacer(1, 5),
                para(job["note"], 10),
            ]
        )
    doc.build(story, onFirstPage=layout, onLaterPages=layout)
    return bio.getvalue()
