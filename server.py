"""Local-only Dielňa server. Open the printed address in the system browser."""

import argparse
import json
import re
import sqlite3
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

import jobs
import quote

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
FILES = {
    "/": ("index.html", "text/html;charset=utf-8"),
    "/app.js": ("app.js", "text/javascript;charset=utf-8"),
    "/workshop.js": ("workshop.js", "text/javascript;charset=utf-8"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
    "/style.css": ("style.css", "text/css;charset=utf-8"),
    "/fonts/IBMPlexSans-Regular.ttf": ("fonts/IBMPlexSans-Regular.ttf", "font/ttf"),
    "/fonts/IBMPlexSans-SemiBold.ttf": ("fonts/IBMPlexSans-SemiBold.ttf", "font/ttf"),
}


class LocalHandler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def send(self, code, body, mime="application/json;charset=utf-8", filename=None):
        data = (
            body
            if isinstance(body, bytes)
            else json.dumps(body, ensure_ascii=False).encode()
        )
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; "
            "object-src 'none'; base-uri 'none'; form-action 'self'",
        )
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Length", str(len(data)))
        if filename:
            self.send_header(
                "Content-Disposition", f'attachment; filename="{filename}"'
            )
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        return self.headers.get("Host") == self.server.local_host and self.headers.get(
            "Sec-Fetch-Site", "none"
        ) in ("none", "same-origin")

    def do_GET(self):
        if not self.allowed():
            return self.send(403, {"error": "Použi lokálnu adresu."})
        path = self.path.partition("?")[0]
        try:
            if path in FILES:
                name, mime = FILES[path]
                return self.send(200, (WEB / name).read_bytes(), mime)
            if path == "/api/jobs":
                return self.send(200, jobs.all_jobs(self.server.db))
            if path == "/api/export.csv":
                return self.send(
                    200,
                    jobs.report_csv(jobs.all_jobs(self.server.db)),
                    "text/csv;charset=utf-8",
                    "dielna.csv",
                )
            match = re.fullmatch(r"/api/jobs/([1-9][0-9]{0,9})/quote\.pdf", path)
            if match:
                job = jobs.fetch(self.server.db, int(match.group(1)))
                query = parse_qs(self.path.partition("?")[2], keep_blank_values=True)
                if "revision" in query and query["revision"] != [str(job["revision"])]:
                    return self.send(
                        409, {"error": "Ponuka sa zmenila. Obnov údaje pred exportom."}
                    )
                language = query.get("lang", ["sk"])
                if language not in (["sk"], ["en"]) or set(query) - {"revision", "lang"}:
                    return self.send(400, {"error": "Skontroluj jazyk a verziu."})
                prefix = "quote" if language == ["en"] else "ponuka"
                return self.send(
                    200,
                    quote.build(job, lang=language[0]),
                    "application/pdf",
                    f"{prefix}-{job['id']:04d}-v{job['revision']}.pdf",
                )
            return self.send(404, {"error": "Neznáma adresa."})
        except LookupError:
            return self.send(404, {"error": "Zákazka neexistuje."})
        except (OSError, sqlite3.Error):
            return self.send(500, {"error": "Súbor sa nepodarilo načítať."})

    def do_POST(self):
        if (
            not self.allowed()
            or self.headers.get("Origin") != "http://" + self.server.local_host
        ):
            return self.send(403, {"error": "Cudzí pôvod požiadavky."})
        if self.headers.get_content_type() != "application/json":
            return self.send(415, {"error": "Očakávam JSON."})
        if self.path not in ("/api/jobs", "/api/quit", "/api/preparation.csv",
                             "/api/check", "/api/sheet.pdf"):
            return self.send(404, {"error": "Neznáma adresa."})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                return self.send(413, {"error": "Zmenši ponuku."})
            payload = json.loads(self.rfile.read(size))
            if self.path == "/api/check":
                jobs.check_snapshot(self.server.db, payload)
                return self.send(200, {"ok": True})
            if self.path == "/api/sheet.pdf":
                record, checked = jobs.print_packet(self.server.db, payload)
                kind, lang = payload["kind"], payload["lang"]
                prefix = kind if lang == "en" else {"work": "pracovny-list", "handover": "preberaci-list"}[kind]
                return self.send(
                    200,
                    quote.build(record, lang=lang, kind=kind, checked=checked),
                    "application/pdf",
                    f"{prefix}-{record['id']:04d}-v{record['revision']}.pdf",
                )
            if self.path == "/api/preparation.csv":
                return self.send(
                    200,
                    jobs.preparation_csv(self.server.db, payload),
                    "text/csv;charset=utf-8",
                    "dielna-priprava.csv",
                )
            if self.path == "/api/quit":
                if payload != {"close": True}:
                    return self.send(400, {"error": "Neplatný príkaz."})
                self.send(200, {"ok": True})
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return
            return self.send(200, jobs.apply(self.server.db, payload))
        except jobs.Conflict as exc:
            return self.send(409, {"error": str(exc)})
        except jobs.Invalid as exc:
            return self.send(400, {"error": str(exc)})
        except (ValueError, TypeError, LookupError, RecursionError):
            return self.send(400, {"error": "Skontroluj vstupné údaje."})
        except sqlite3.Error:
            return self.send(
                503, {"error": "Databáza je zaneprázdnená. Skús to znova."}
            )


def serve(path, port=0):
    jobs.init(path)
    http = ThreadingHTTPServer(("127.0.0.1", port), LocalHandler)
    http.db = path
    http.local_host = "127.0.0.1:" + str(http.server_port)
    return http


def main():
    parser = argparse.ArgumentParser(description="Dielňa | Zákazky a cenové ponuky")
    parser.add_argument("--version", action="version", version="Dielna 1.2.0")
    parser.add_argument("--port", default=0, type=int)
    folder = Path(sys.executable).parent if getattr(sys, "frozen", False) else ROOT
    parser.add_argument("--data-dir", type=Path, default=folder / "data")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    with serve(args.data_dir / "dielna.sqlite3", args.port) as http:
        url = "http://" + http.local_host + "/"
        print("Dielna   " + url, flush=True)
        print("Version 1.2.0", flush=True)
        print("Close using the button in the browser or Ctrl+C.", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
