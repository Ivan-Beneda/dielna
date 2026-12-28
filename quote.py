"""Paginated A4 quotes, work sheets and handover documents in Slovak or English."""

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
from reportlab.platypus import Flowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from reportlab.platypus.flowables import KeepTogether

from jobs import cost

ROOT = Path(__file__).resolve().parent
LOCK = Lock()
INK = "#172F3A"
LINE = "#CDD2CF"
ACCENT = "#B63C13"
PAPER = "#F4F2EB"


def money(cents, en=False):
    if en:
        return f"€{cents // 100:,}.{cents % 100:02d}"
    amount = f"{cents // 100:,}".replace(",", " ")
    return amount + f",{cents % 100:02d} €"


def qty(hundredths, en=False):
    text = f"{hundredths // 100},{hundredths % 100:02d}".rstrip("0").rstrip(",")
    return text.replace(",", ".") if en else text


def stamp(iso, en=False):
    return date.fromisoformat(iso).strftime("%Y-%m-%d" if en else "%d.%m.%Y")


class Mark(Flowable):
    """Vector box for a pencil or an on-screen tick, independent of symbol fonts."""

    def __init__(self, checked):
        super().__init__()
        self.width = self.height = 12
        self.hAlign = "CENTER"
        self.checked = checked

    def draw(self):
        canvas = self.canv
        canvas.saveState()
        canvas.setStrokeColor(colors.HexColor(INK))
        canvas.setLineWidth(0.75)
        canvas.rect(0.5, 0.5, 11, 11)
        if self.checked:
            canvas.setLineWidth(1.7)
            canvas.line(2.4, 6, 5, 3.2)
            canvas.line(5, 3.2, 9.9, 9)
        canvas.restoreState()


def build(job, lang="sk", kind="quote", checked=()):
    if lang not in ("sk", "en") or kind not in ("quote", "work", "handover"):
        raise ValueError("Unsupported document")
    # ReportLab's font registry is global.
    with LOCK:
        return _build(job, lang, kind, checked)


def _build(job, lang, kind, checked):
    en = lang == "en"

    def t(sk, english):
        return english if en else sk

    def quantity(item):
        unit = item["unit"]
        if en:
            unit = {"ks": "pcs", "bal.": "pack"}.get(unit, unit)
        return qty(item["qty"], en) + " " + unit

    title, code = {
        "quote": (t("Cenová ponuka", "Price quote"), t("CP", "Q")),
        "work": (t("Pracovný list", "Work sheet"), t("PL", "WS")),
        "handover": (t("Preberací list", "Handover form"), t("OP", "HO")),
    }[kind]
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
        author="Dielňa",
        title=title,
    )
    w = doc.width - 12
    ref = f"{code}-{job['id']:04d} / {job['revision']:02d}"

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
        canvas.drawString(78, A4[1] - 48, title)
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
            "Dielňa    /    " + ref + t("    /    Dátum exportu ", "    /    Exported ") +
            stamp(date.today().isoformat(), en),
        )
        canvas.drawRightString(A4[0] - 50, 35, t("Strana ", "Page ") + str(canvas.getPageNumber()))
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
    fields = [(t("Plánovaný termín", "Due date"), stamp(job["due"], en))]
    widths = [w * 0.38, w * 0.37, w * 0.25]
    if kind == "work":
        fields += [(t("Položky", "Items"), str(len(job["lines"]))),
                   (t("Označené", "Checked"), str(len(checked)))]
    else:
        fields = [
            (t("Dodávateľ", "Supplier"), line_text(job["supplier"])),
            (t("Odberateľ", "Customer"), line_text(job["client"])),
            *fields,
        ]
    story += [
        table(
            [[[para(k, 9), Spacer(1, 3), para(v, 10, True)] for k, v in fields]],
            widths,
        ),
        Spacer(1, 22),
    ]
    labels = [t("Č.", "No."), t("Práca a materiál", "Work and materials"), t("Množstvo", "Quantity")]
    if kind == "quote":
        labels += [t("Cena za MJ", "Unit rate"), t("Spolu", "Amount")]
        widths = [32, w - 309, 79, 87, 111]
    else:
        labels += [t("Kontrola", "Check")]
        widths = [32, w - 198, 102, 64]
    data = [[
        para(x, 9, True, "#FFFFFF", 0 if i < 2 else 1 if kind != "quote" and i == 3 else 2)
        for i, x in enumerate(labels)
    ]]
    for index, item in enumerate(job["lines"], 1):
        row = [
            para(f"{index:02}", 9, False, "#465C66"),
            para(line_text(item["name"])),
            para(quantity(item), 9, align=2),
        ]
        if kind == "quote":
            row += [
                para(money(item["price"], en), 9, align=2),
                para(money(cost(item), en), 9, True, align=2),
            ]
        else:
            row.append(Mark(index - 1 in checked))
        data.append(row)
    items = table(data, widths, True)
    items.setStyle(TableStyle([
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8F8F5")])
    ]))
    story += [items, Spacer(1, 15)]
    if kind != "quote":
        rows = [t("Skontrolované položky", "Items checked") + f"    {len(checked)} / {len(job['lines'])}"]
        for code, label in (("h", t("Práca", "Labour")), ("km", t("Doprava", "Travel"))):
            value = sum(line["qty"] for line in job["lines"] if line["unit"] == code)
            if value:
                rows.append(label + "  " + qty(value, en) + " " + code)
        summary = table([[para("      /      ".join(rows), 10, True)]], [w])
        notes = Table([[""], [""], [""]], colWidths=[w], rowHeights=[22, 22, 22], hAlign="LEFT")
        notes.setStyle(TableStyle([
            ("LINEBELOW", (0, 0), (-1, -1), 0.6, colors.HexColor(LINE)),
        ]))
        if kind == "handover":
            remarks = t("Výhrady a dohodnuté úpravy", "Exceptions and agreed changes")
            fields = t(["Dátum odovzdania", "Odovzdal", "Prevzal"],
                       ["Handover date", "Handed over by", "Received by"])
            note = t(
                "Kontrolné značky opisujú stav pri tlači. Odovzdanie potvrďte ručne.",
                "Ticks reflect the current checklist. Confirm handover by hand.",
            )
        else:
            remarks = t("Poznámky k práci", "Site notes")
            fields = t(["Dátum práce", "Kontrola", "Ďalší krok"],
                       ["Work date", "Checked by", "Next step"])
            note = t(
                "Pracovná kópia bez cien. Značky platia len pre tento výtlačok.",
                "Work copy without prices. Ticks apply only to this printout.",
            )
        cells = [[para(label, 9) for label in fields]]
        sign = Table(cells, colWidths=[w * 0.3, w * 0.35, w * 0.35], hAlign="LEFT")
        sign.setStyle(TableStyle([
            ("LINEABOVE", (0, 0), (-1, 0), 0.7, colors.HexColor(INK)),
            ("LINEAFTER", (0, 0), (1, 0), 0.5, colors.HexColor(LINE)),
            ("TOPPADDING", (0, 0), (-1, 0), 6),
        ]))
        story += [KeepTogether([
            summary, Spacer(1, 16), para(remarks, 11, True), notes,
            Spacer(1, 44), sign, Spacer(1, 8), para(note, 9),
        ])]
        doc.build(story, onFirstPage=layout, onLaterPages=layout)
        return bio.getvalue()

    breakdown_rows = []
    for label, unit in ((t("Práca", "Labour"), "h"), (t("Doprava", "Travel"), "km"),
                        (t("Ostatné položky", "Other items"), "")):
        group = [entry for entry in job["lines"]
                 if (entry["unit"] if entry["unit"] in ("h", "km") else "") == unit]
        if group:
            number = qty(sum(entry["qty"] for entry in group), en) + " " + unit
            group_label = label + (" (" + number + ")" if unit else "")
            amount = money(sum(cost(entry) for entry in group), en)
            breakdown_rows.append([para(group_label, 9), para(amount, 9, align=2)])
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
    breakdown = [para(t("Rozpis pred zľavou", "Before discount"), 10, True), Spacer(1, 5), groups]
    summary = [
        [breakdown, para(t("Medzisúčet", "Subtotal"), 10),
         para(money(job["gross"], en), 10, align=2)],
        ["", para(t("Zľava ", "Discount ") + str(job["discount"]) + " %", 10),
         para(("- " if job["saving"] else "") + money(job["saving"], en), 10, align=2)],
        ["", para(t("Cena spolu", "Total"), 13, True), para(money(job["total"], en), 13, True, align=2)],
    ]
    amounts = table(summary, [w * 0.455, w * 0.205, w * 0.34])
    amounts.setStyle(TableStyle([
        ("SPAN", (0, 0), (0, -1)),
        ("BACKGROUND", (0, 0), (0, -1), colors.white),
        ("BACKGROUND", (1, -1), (-1, -1), colors.HexColor("#E5ECEE")),
        ("LINEABOVE", (1, -1), (-1, -1), 1.1, colors.HexColor(INK)),
    ]))
    story += [
        KeepTogether(
            [
                amounts,
                Spacer(1, 12),
                para(
                    t("Sumy sú uvedené v eurách podľa zadaných cien. Táto ponuka neslúži ako faktúra.",
                      "Amounts in euros reflect the entered rates. This quote is not an invoice."),
                    9,
                ),
            ]
        )
    ]
    if job["note"]:
        story.extend(
            [
                Spacer(1, 20),
                para(t("Poznámka k ponuke", "Quote note"), 11, True, follow=True),
                para(job["note"], 10),
            ]
        )
    doc.build(story, onFirstPage=layout, onLaterPages=layout)
    return bio.getvalue()
