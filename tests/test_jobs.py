import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path

import jobs


class JobTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "test.sqlite"
        jobs.init(self.db)
        self.item = {"name": "Lišta", "unit": "m", "price": 199, "qty": 150}
        self.job = {
            "title": "Police",
            "client": "Ďatelina",
            "supplier": "Stolár",
            "note": "",
            "due": "2026-12-30",
            "lines": [self.item],
            "discount": 7,
        }
        self.create = {"op": "save", "id": 0, "revision": 0, "job": self.job}

    def test_exact_costs(self):
        self.assertEqual(
            jobs.totals(self.job), {"gross": 299, "saving": 21, "total": 278}
        )
        self.assertEqual(jobs.cost({"qty": 1, "price": 49}), 0)
        self.assertEqual(jobs.cost({"qty": 1, "price": 50}), 1)

    def test_durable(self):
        jobs.apply(self.db, self.create)
        jobs.init(self.db)
        self.assertEqual(jobs.fetch(self.db, 1)["client"], "Ďatelina")
        self.assertEqual(len(jobs.all_jobs(self.db)), 1)

    def test_invalid_is_atomic(self):
        jobs.apply(self.db, self.create)
        for key, bad in [
            ("qty", -1),
            ("qty", True),
            ("unit", "!"),
            ("price", "1"),
            ("name", ""),
        ]:
            new = deepcopy(self.job)
            new["lines"].append({**self.item, key: bad})
            with self.assertRaises(jobs.Invalid):
                jobs.apply(self.db, {"op": "save", "job": new, "id": 1, "revision": 1})
        self.assertEqual(jobs.fetch(self.db, 1)["revision"], 1)

    def test_statuses(self):
        jobs.apply(self.db, self.create)
        with self.assertRaises(jobs.Invalid):
            jobs.apply(self.db, {"op": "back", "id": 1, "revision": 1, "job": None})
        for rev in range(1, 5):
            updated = jobs.apply(
                self.db, {"op": "advance", "id": 1, "revision": rev, "job": None}
            )
            self.assertEqual(updated["stage"], rev)
            self.assertEqual(updated["events"][0]["event"], jobs.STAGES[rev])
        with self.assertRaises(jobs.Invalid):
            jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 5, "job": None})
        self.assertEqual(
            jobs.apply(self.db, {"op": "back", "id": 1, "revision": 5, "job": None})[
                "stage"
            ],
            3,
        )

    def test_concurrent_edits(self):
        jobs.apply(self.db, self.create)

        def save(i):
            try:
                jobs.apply(
                    self.db,
                    {
                        "op": "save",
                        "id": 1,
                        "revision": 1,
                        "job": {**self.job, "title": str(i)},
                    },
                )
                return 1
            except jobs.Conflict:
                return 0

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sum(pool.map(save, range(8))), 1)
        self.assertEqual(len(jobs.fetch(self.db, 1)["events"]), 2)

    def test_protect_approved_price(self):
        jobs.apply(self.db, self.create)
        jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 1, "job": None})
        with self.assertRaises(jobs.Invalid):
            jobs.apply(self.db, {**self.create, "id": 1, "revision": 2})

    def test_bad_values(self):
        for k, v in [
            ("discount", -1),
            ("discount", 101),
            ("due", "2026-02-29"),
            ("due", "20261231"),
            ("lines", []),
            ("lines", [self.item] * 61),
            ("supplier", ""),
            ("note", "A" * 601),
        ]:
            with self.assertRaises(jobs.Invalid):
                jobs.validate({**self.job, k: v})

    def test_csv_quotes_formula_prefixes(self):
        jobs.apply(self.db, {**self.create, "job": {**self.job, "client": "=3+4"}})
        data = jobs.report_csv(jobs.all_jobs(self.db)).decode("utf-8-sig")
        self.assertIn(";'=3+4;", data)
        self.assertIn(";draft;278", data)
