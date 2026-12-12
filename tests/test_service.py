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
