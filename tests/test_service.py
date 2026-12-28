import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path

import jobs
import quote
import server


class ServiceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "orders.sqlite3"
        self.http = server.serve(self.path)
        self.addCleanup(self.http.server_close)
        self.worker = threading.Thread(
            target=self.http.serve_forever, args=(0.01,), daemon=True
        )
        self.worker.start()
        self.addCleanup(self.http.shutdown)
        item = {
            "name": "Lišta & farebná <lazúra>",
            "unit": "m",
            "price": 340,
            "qty": 250,
        }
        self.job = {
            "title": "Ľavá časť štítu & obloženie",
            "client": "Ďatelina",
            "supplier": "Stolár",
            "note": "Odvoz v cene.",
            "due": "2026-12-30",
            "lines": [item],
            "discount": 7,
        }

    def call(self, path, data=None, headers=None):
        c = HTTPConnection("127.0.0.1", self.http.server_port, timeout=8)
        h = {
            "Content-Type": "application/json",
            "Origin": "http://" + self.http.local_host,
        }
        h.update(headers or {})
        try:
            c.request(
                "POST" if data is not None else "GET",
                path,
                json.dumps(data) if data is not None else None,
                h,
            )
            response = c.getresponse()
            return response.status, response.read()
        finally:
            c.close()

    def test_incomplete_or_cross_origin(self):
        self.assertEqual(
            self.call("/api/jobs", {}, {"Origin": "https://example.invalid"})[0], 403
        )
        self.assertEqual(
            self.call("/api/jobs", {}, {"Content-Type": "text/plain"})[0], 415
        )
        self.assertEqual(
            self.call("/api/jobs", {}, {"Host": "example.invalid"})[0], 403
        )
        self.assertEqual(self.call("/api/jobs", {"title": "a" * 75000})[0], 413)
        self.assertEqual(self.call("/../server.py")[0], 404)
        self.assertEqual(self.call("/api/jobs")[1], b"[]")

    def test_quote_csv_and_status(self):
        data = {"op": "save", "job": self.job, "id": 0, "revision": 0}
        code, result = self.call("/api/jobs", data)
        self.assertEqual(code, 200)
        self.assertEqual(json.loads(result)["total"], 790)
        change = {"op": "advance", "id": 1, "revision": 1, "job": None}
        self.assertEqual(self.call("/api/jobs", change)[0], 200)
        self.assertEqual(self.call("/api/jobs", change)[0], 409)
        self.assertIn(b";approved;790", self.call("/api/export.csv")[1])
        self.assertEqual(self.call("/api/jobs/2/quote.pdf")[0], 404)
        self.assertEqual(self.call("/api/jobs/1/quote.pdf")[1][:4], b"%PDF")

    def test_multipage(self):
        self.job["lines"] *= 60
        self.job["note"] = "Žľab s číslom. " * 35
        job = jobs.apply(
            self.path, {"op": "save", "job": self.job, "id": 0, "revision": 0}
        )
        data = quote.build(job)
        self.assertGreaterEqual(data.count(b"/Type /Page\n"), 3)
        self.assertIn(b"%%EOF", data)

    def test_revision_specific_quote_and_material_only_snapshot(self):
        first = {
            **self.job,
            "lines": [
                {"name": "Lišta", "unit": "m", "qty": 125, "price": 800},
                {"name": "Lišta", "unit": "ks", "qty": 100, "price": 100},
                {"name": "Montáž", "unit": "h", "qty": 250, "price": 3100},
            ],
        }
        second = {
            **self.job,
            "lines": [
                {"name": "Lišta ", "unit": "m", "qty": 250, "price": 600},
                {"name": "Lis\u030cta", "unit": "m", "qty": 25, "price": 600},
                {"name": "=2+3", "unit": "ks", "qty": 200, "price": 3600},
                {"name": "Cesta", "unit": "km", "qty": 3790, "price": 21},
            ],
        }
        for index, data in enumerate([first, second], 1):
            code, _ = self.call(
                "/api/jobs", {"op": "save", "id": 0, "revision": 0, "job": data}
            )
            self.assertEqual(code, 200)
            self.assertEqual(self.call("/api/jobs", {
                "op": "advance", "id": index, "revision": 1, "job": None
            })[0], 200)

        self.assertEqual(self.call("/api/jobs/1/quote.pdf?revision=1")[0], 409)
        self.assertEqual(self.call("/api/jobs/1/quote.pdf?revision=2&revision=1")[0], 409)
        self.assertEqual(self.call("/api/jobs/1/quoteXpdf")[0], 404)
        self.assertEqual(self.call("/api/jobs/1/quote.pdf?revision=2")[1][:4], b"%PDF")
        selected = [{"id": 1, "revision": 2}, {"id": 2, "revision": 2}]
        path = "/api/preparation.csv"
        before = self.call("/api/jobs")[1]
        status, content = self.call(path, {"jobs": selected})
        self.assertEqual(status, 200)
        result = content.decode("utf-8-sig")
        self.assertIn("items;Lišta;m;4,00;Z-0001 v2 | Z-0002 v2", result)
        self.assertIn("items;Lišta;ks;1,00;", result)
        self.assertIn("items;'=2+3;ks;2,00;", result)
        self.assertIn("hours;Montáž;h;2,50;", result)
        self.assertIn("travel;Cesta;km;37,90;", result)
        for column in ["client", "title", "note", "supplier"]:
            self.assertNotIn(self.job[column], result)
        self.assertEqual(before, self.call("/api/jobs")[1])
        self.assertEqual(self.call(path, {"jobs": selected + selected})[0], 400)
        self.assertEqual(self.call(path, {"jobs": []})[0], 400)
        self.assertEqual(self.call(path, {"jobs": [{"id": True, "revision": 1}]})[0], 400)
        self.assertEqual(self.call(path, {"jobs": [{"id": 1, "revision": 1}]})[0], 409)
        self.assertEqual(self.call(path, {"jobs": selected}, {"Origin": "https://example.invalid"})[0], 403)
        self.call("/api/jobs", {"op": "back", "id": 2, "revision": 2, "job": None})
        self.assertEqual(self.call(path, {"jobs": selected})[0], 409)
        self.assertEqual(self.call(path, {"jobs": [{"id": 2, "revision": 3}]})[0], 409)

    def test_checked_packet_print_and_combined_revision_check(self):
        self.call("/api/jobs", {"op": "save", "id": 0, "revision": 0, "job": self.job})
        self.call("/api/jobs", {"op": "advance", "id": 1, "revision": 1, "job": None})
        variant = {"op": "variant", "id": 1, "revision": 2, "job": {**self.job, "title": "B"}}
        self.assertEqual(self.call("/api/jobs", variant)[0], 200)
        selection = [{"id": 1, "revision": 2}, {"id": 2, "revision": 1}]
        self.assertEqual(self.call("/api/check", {"jobs": selection}), (200, b'{"ok": true}'))
        for invalid in [[], [selection[0]] * 2, [{"id": False, "revision": 1}], [None]]:
            self.assertEqual(self.call("/api/check", {"jobs": invalid})[0], 400)
        for lang in ("sk", "en"):
            query = "/api/jobs/1/quote.pdf?revision=2&lang=" + lang
            self.assertEqual(self.call(query)[1][:4], b"%PDF")
            self.assertEqual(self.call(query + "&lang=en")[0], 400)
        self.assertEqual(self.call("/api/jobs/1/quote.pdf?lang=de")[0], 400)
        req = {"id": 1, "revision": 2, "kind": "work", "lang": "sk", "checked": [0]}
        before = self.call("/api/jobs")[1]
        endpoint = "/api/sheet.pdf"
        for changes in ({"checked": [True]}, {"checked": [-1]}, {"checked": [0, 0]},
                        {"checked": [1]}, {"lang": "xx"}, {"kind": "invoice"}, {"extra": 42}):
            self.assertEqual(self.call(endpoint, {**req, **changes})[0], 400)
        self.assertEqual(self.call(endpoint, req, {"Origin": "https://example.invalid"})[0], 403)
        self.assertEqual(self.call(endpoint, req)[1][:4], b"%PDF")
        self.assertEqual(self.call("/api/jobs")[1], before)
        self.call("/api/jobs", {"op": "advance", "id": 1, "revision": 2, "job": None})
        self.assertEqual(self.call(endpoint, req)[0], 409)
        self.assertEqual(self.call("/api/jobs", variant)[0], 409)
        self.assertEqual(self.call("/api/check", {"jobs": selection})[0], 409)
        req.update(revision=3, kind="handover")
        for lang in ("sk", "en"):
            self.assertEqual(self.call(endpoint, {**req, "lang": lang})[1][:4], b"%PDF")
        done = {"op": "handover", "id": 1, "revision": 3, "job": {"checked": [0]}}
        self.assertEqual(self.call("/api/jobs", done)[0], 200)
        self.assertEqual(self.call("/api/jobs", done)[0], 409)
        self.assertEqual(self.call(endpoint, req)[0], 409)
        self.assertEqual(self.call(endpoint, {**req, "revision": 4})[1][:4], b"%PDF")

    def test_long_work_and_handover_pdfs_are_paginated_in_both_languages(self):
        self.job["lines"] *= 60
        self.call("/api/jobs", {"op": "save", "id": 0, "revision": 0, "job": self.job})
        for rev in (1, 2):
            self.call("/api/jobs", {"op": "advance", "id": 1, "revision": rev, "job": None})
        for lang in ("sk", "en"):
            for kind in ("work", "handover"):
                status, pdf = self.call("/api/sheet.pdf", {
                    "id": 1, "revision": 3, "lang": lang, "kind": kind, "checked": list(range(0, 60, 2)),
                })
                self.assertEqual(status, 200)
                self.assertGreaterEqual(pdf.count(b"/Type /Page\n"), 3)
                self.assertIn(b"%%EOF", pdf)
