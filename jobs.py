"""Job costing and workflow. Only this module owns the SQLite schema."""

import csv
import sqlite3
import unicodedata
from contextlib import contextmanager
from datetime import UTC, date, datetime
from io import StringIO
from pathlib import Path

STAGES = ("draft", "approved", "work", "done", "paid")
UNITS = ("ks", "h", "m", "m²", "km", "bal.")
FIELDS = {"client", "title", "due", "lines", "discount", "note", "supplier"}


class Invalid(ValueError):
    """The request cannot represent a valid job."""


class Conflict(Invalid):
    """Another tab has already saved a newer revision."""


def string(value, limit, required=True):
    if not isinstance(value, str) or len(value) > limit:
        raise Invalid("Dĺžka textu presahuje povolený rozsah.")
    clean = value.strip()
    if any(ord(c) < 32 and c != "\n" for c in clean):
        raise Invalid("Neplatný znak.")
    if required and not clean:
        raise Invalid("Vyplň všetky povinné polia.")
    return clean


def integer(value, low, high):
    if type(value) is not int or not low <= value <= high:
        raise Invalid("Neplatná suma alebo množstvo.")
    return value


def validate(data):
    if not isinstance(data, dict) or set(data) != FIELDS:
        raise Invalid("Skontroluj údaje zákazky.")
    try:
        due = date.fromisoformat(string(data["due"], 10)).isoformat()
    except (ValueError, TypeError) as exc:
        raise Invalid("Vyber platný termín.") from exc
    if data["due"] != due:
        raise Invalid("Dátum musí mať formát RRRR-MM-DD.")
    lines = data["lines"]
    if not isinstance(lines, list) or not 1 <= len(lines) <= 60:
        raise Invalid("Ponuka potrebuje aspoň jednu a najviac 60 položiek.")
    items = []
    for line in lines:
        if not isinstance(line, dict) or set(line) != {"name", "unit", "qty", "price"}:
            raise Invalid("Neplatná položka.")
        if line["unit"] not in UNITS:
            raise Invalid("Neznáma jednotka.")
        items.append(
            {
                "name": string(line["name"], 110),
                "unit": line["unit"],
                "qty": integer(line["qty"], 1, 1_000_000),
                "price": integer(line["price"], 0, 10_000_000),
            }
        )
    return {
        "client": string(data["client"], 90),
        "supplier": string(data["supplier"], 90),
        "title": string(data["title"], 110),
        "note": string(data["note"], 600, False),
        "due": due,
        "lines": items,
        "discount": integer(data["discount"], 0, 100),
    }


def cost(item):
    # Quantity uses hundredths of a unit. Round each charge half-up to a cent.
    return (item["qty"] * item["price"] + 50) // 100


def totals(job):
    gross = sum(cost(item) for item in job["lines"])
    saving = (gross * job["discount"] + 50) // 100
    return {"gross": gross, "saving": saving, "total": gross - saving}


def utc():
    return datetime.now(UTC).isoformat(timespec="seconds")


def init(path):
    Path(path).parent.mkdir(exist_ok=True, parents=True)
    with session(path, True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS jobs (
            id INTEGER PRIMARY KEY,
            revision INTEGER NOT NULL CHECK (revision > 0),
            title TEXT NOT NULL, client TEXT NOT NULL, supplier TEXT NOT NULL,
            due TEXT NOT NULL, note TEXT NOT NULL, discount INTEGER NOT NULL CHECK (discount BETWEEN 0 AND 100),
            stage INTEGER NOT NULL CHECK (stage BETWEEN 0 AND 4)
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS items (
            job_id INTEGER NOT NULL REFERENCES jobs(id), pos INTEGER NOT NULL,
            name TEXT NOT NULL, unit TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0),
            price INTEGER NOT NULL CHECK(price>=0), PRIMARY KEY(job_id,pos)
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS history (
            job_id INTEGER NOT NULL REFERENCES jobs(id), revision INTEGER NOT NULL,
            event TEXT NOT NULL, time TEXT NOT NULL, cents INTEGER NOT NULL,
            PRIMARY KEY(job_id,revision)
        )""")
        db.execute("CREATE INDEX IF NOT EXISTS jobs_due ON jobs(due)")


@contextmanager
def session(path, write=False):
    db = sqlite3.connect(path, timeout=6, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def load(db, job_id):
    row = db.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
    if not row:
        raise LookupError("Zákazka neexistuje.")
    job = dict(row)
    job["lines"] = [
        dict(x)
        for x in db.execute(
            "SELECT name,unit,qty,price FROM items WHERE job_id=? ORDER BY pos",
            (job_id,),
        )
    ]
    job["events"] = [
        dict(x)
        for x in db.execute(
            "SELECT revision,event,time,cents FROM history WHERE job_id=? ORDER BY revision DESC",
            (job_id,),
        )
    ]
    job.update(totals(job))
    return job


def fetch(path, job_id):
    with session(path) as db:
        return load(db, job_id)


def all_jobs(path):
    with session(path) as db:
        return [
            load(db, row[0])
            for row in db.execute("SELECT id FROM jobs ORDER BY due,id")
        ]


def checked_lines(value, count, complete=False):
    """Validate a temporary checklist without storing its contents."""
    if not isinstance(value, list) or len(value) > count:
        raise Invalid("Skontroluj označené položky.")
    selected = {integer(i, 0, count - 1) for i in value}
    if len(selected) != len(value) or (complete and len(selected) != count):
        raise Invalid("Každú položku potvrď práve raz.")
    return selected


def check_snapshot(path, request):
    """Validate the displayed revisions together before printing a combined view."""
    if not isinstance(request, dict) or set(request) != {"jobs"}:
        raise Invalid("Skontroluj výber zákaziek.")
    records = request["jobs"]
    if not isinstance(records, list) or not records:
        raise Invalid("Vyber zákazky.")
    seen = set()
    with session(path) as db:
        for record in records:
            if not isinstance(record, dict) or set(record) != {"id", "revision"}:
                raise Invalid("Skontroluj čísla a verzie.")
            key = integer(record["id"], 1, 2_147_483_647)
            version = integer(record["revision"], 1, 2_147_483_647)
            if key in seen:
                raise Invalid("Zákazka sa vo výbere opakuje.")
            seen.add(key)
            row = db.execute("SELECT revision FROM jobs WHERE id=?", (key,)).fetchone()
            if not row or row["revision"] != version:
                raise Conflict("Zákazky sa zmenili. Obnov údaje a skontroluj výber.")


def print_packet(path, request):
    """Load one coherent version. A work copy excludes parties, rates and notes."""
    if not isinstance(request, dict) or set(request) != {"id", "revision", "kind", "lang", "checked"}:
        raise Invalid("Neplatný list.")
    key = integer(request["id"], 1, 2_147_483_647)
    version = integer(request["revision"], 1, 2_147_483_647)
    kind = request["kind"]
    if kind not in ("work", "handover") or request["lang"] not in ("sk", "en"):
        raise Invalid("Skontroluj druh a jazyk listu.")
    current = fetch(path, key)
    if current["revision"] != version:
        raise Conflict("Zákazka sa zmenila. Obnov údaje pred tlačou.")
    if current["stage"] < (2 if kind == "handover" else 1):
        raise Invalid("Tento list ešte nie je dostupný.")
    marks = checked_lines(request["checked"], len(current["lines"]))
    fields = ["id", "revision", "title", "due"]
    if kind == "handover":
        fields.extend(("client", "supplier"))
    packet = {field: current[field] for field in fields}
    packet["lines"] = [
        {field: row[field] for field in ("name", "unit", "qty")}
        for row in current["lines"]
    ]
    return packet, marks


def apply(path, request):
    if not isinstance(request, dict) or set(request) != {"op", "id", "revision", "job"}:
        raise Invalid("Neplatný príkaz.")
    op = request["op"]
    job_id = integer(request["id"], 0, 2_147_483_647)
    revision = integer(request["revision"], 0, 2_147_483_647)
    if op not in ("save", "advance", "back", "variant", "handover"):
        raise Invalid("Neplatná zmena.")
    with session(path, True) as db:
        if job_id:
            current = load(db, job_id)
            if revision != current["revision"]:
                raise Conflict("Iné okno už zákazku upravilo. Obnov údaje.")
        elif op != "save" or revision:
            raise Invalid("Chýba zákazka.")
        if op in ("save", "variant"):
            record = validate(request["job"])
            if op == "variant":
                # Never rewrite the source or encode a parent reference in the note.
                if any(record[key] != current[key] for key in ("supplier", "client")):
                    raise Invalid("Variant musí mať rovnakého dodávateľa a odberateľa.")
                job_id, revision = 0, 0
            if not job_id:
                cur = db.execute(
                    """INSERT INTO jobs
                    (revision,title,client,supplier,due,note,discount,stage)
                    VALUES (1,:title,:client,:supplier,:due,:note,:discount,0)""",
                    record,
                )
                job_id = cur.lastrowid
            else:
                if current["stage"] != 0:
                    raise Invalid("Na úpravu ceny vráť zákazku do ponuky.")
                db.execute(
                    """UPDATE jobs SET revision=revision+1,title=:title,client=:client,
                    supplier=:supplier,due=:due,note=:note,discount=:discount WHERE id=:id""",
                    {**record, "id": job_id},
                )
                db.execute("DELETE FROM items WHERE job_id=?", (job_id,))
            for pos, item in enumerate(record["lines"]):
                db.execute(
                    """INSERT INTO items(job_id,pos,name,unit,qty,price)
                    VALUES (:id,:pos,:name,:unit,:qty,:price)""",
                    {**item, "pos": pos, "id": job_id},
                )
            event = "create" if not revision else "edit"
        else:
            if op == "handover":
                payload = request["job"]
                if current["stage"] != 2 or not isinstance(payload, dict) or set(payload) != {"checked"}:
                    raise Invalid("Odovzdať môžeš iba rozpracovanú zákazku.")
                checked_lines(payload["checked"], len(current["lines"]), complete=True)
            elif request["job"] is not None:
                raise Invalid("Zmena stavu nemôže meniť cenu.")
            stage = current["stage"] + (-1 if op == "back" else 1)
            if not 0 <= stage < len(STAGES):
                raise Invalid("Stav sa už nedá posunúť.")
            db.execute(
                "UPDATE jobs SET revision=revision+1,stage=? WHERE id=?",
                (stage, job_id),
            )
            event = STAGES[stage]
        record = load(db, job_id)
        db.execute(
            "INSERT INTO history VALUES (?,?,?,?,?)",
            (job_id, record["revision"], event, utc(), record["total"]),
        )
        return load(db, job_id)


def safe_cell(cell):
    text = str(cell).replace("\r", " ").replace("\n", " ")
    return "'" + text if text.lstrip().startswith(("=", "@", "+", "-")) else text


def preparation(path, request):
    """Read approved work in a single snapshot, without copying customer fields."""
    if not isinstance(request, dict) or set(request) != {"jobs"}:
        raise Invalid("Vyber zákazky na prípravu.")
    chosen = request["jobs"]
    if not isinstance(chosen, list) or not chosen:
        raise Invalid("Vyber aspoň jednu zákazku.")
    seen = set()
    grouped = {}
    with session(path) as db:
        for record in chosen:
            if not isinstance(record, dict) or set(record) != {"id", "revision"}:
                raise Invalid("Neplatný výber zákazky.")
            key = integer(record["id"], 1, 2_147_483_647)
            version = integer(record["revision"], 1, 2_147_483_647)
            if key in seen:
                raise Invalid("Zákazka sa vo výbere opakuje.")
            seen.add(key)
            head = db.execute(
                "SELECT revision,stage FROM jobs WHERE id=?", (key,)
            ).fetchone()
            if not head or head["revision"] != version or head["stage"] not in (1, 2):
                raise Conflict("Zákazky sa zmenili. Obnov údaje a skontroluj výber.")
            for line in db.execute(
                "SELECT name,unit,qty FROM items WHERE job_id=? ORDER BY pos", (key,)
            ):
                # Keep case and accents. A distinct unit always means a distinct row.
                name = unicodedata.normalize("NFC", " ".join(line["name"].split()))
                unit = line["unit"]
                group = {"h": "hours", "km": "travel"}.get(unit, "items")
                item = grouped.setdefault(
                    (name, unit),
                    {"group": group, "name": name, "unit": unit, "qty": 0, "jobs": {}},
                )
                item["qty"] += line["qty"]
                item["jobs"][key] = version
    return list(grouped.values())


def preparation_csv(path, request):
    rows = preparation(path, request)
    output = StringIO(newline="")
    writer = csv.writer(output, delimiter=";")
    writer.writerow(["group", "item", "unit", "quantity", "job_revisions"])
    for row in rows:
        number = row["qty"]
        writer.writerow([
            row["group"],
            safe_cell(row["name"]),
            row["unit"],
            f"{number // 100},{number % 100:02d}",
            " | ".join(f"Z-{key:04d} v{rev}" for key, rev in row["jobs"].items()),
        ])
    return output.getvalue().encode("utf-8-sig")


def report_csv(records):
    output = StringIO(newline="")
    writer = csv.writer(output, delimiter=";")
    writer.writerow(["id", "job", "client", "due", "stage", "euro_cents"])
    for row in records:
        writer.writerow(
            [
                row["id"],
                safe_cell(row["title"]),
                safe_cell(row["client"]),
                row["due"],
                STAGES[row["stage"]],
                row["total"],
            ]
        )
    return output.getvalue().encode("utf-8-sig")
