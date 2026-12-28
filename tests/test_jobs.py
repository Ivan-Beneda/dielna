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

    def test_variant_is_independent_and_requires_the_displayed_source(self):
        jobs.apply(self.db, self.create)
        source = jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 1, "job": None})
        draft = deepcopy(self.job)
        draft.update(title="Police B", discount=0, note="Matný náter")
        draft["lines"][0]["qty"] = 200
        proposal = {"op": "variant", "id": 1, "revision": 2, "job": draft}
        saved = jobs.apply(self.db, proposal)
        self.assertEqual((saved["id"], saved["revision"], saved["stage"]), (2, 1, 0))
        self.assertEqual(saved["total"], 398)
        self.assertEqual(saved["events"][0]["event"], "create")
        self.assertEqual(jobs.fetch(self.db, 1), source)
        for key in ("supplier", "client"):
            with self.assertRaises(jobs.Invalid):
                jobs.apply(self.db, {**proposal, "job": {**draft, key: "Iný"}})
        with self.assertRaises(jobs.Invalid):
            jobs.apply(self.db, {**proposal, "id": 0, "revision": 0})
        jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 2, "job": None})
        with self.assertRaises(jobs.Conflict):
            jobs.apply(self.db, proposal)
        self.assertEqual(len(jobs.all_jobs(self.db)), 2)
        self.assertEqual(jobs.fetch(self.db, 2), saved)

    def test_handover_requires_each_displayed_item_once_and_keeps_only_the_event(self):
        job = {**self.job, "lines": [self.item, {**self.item, "unit": "h"}]}
        jobs.apply(self.db, {**self.create, "job": job})
        command = {"op": "handover", "id": 1, "revision": 1, "job": {"checked": [1, 0]}}
        for rev in (1, 2):
            with self.assertRaises(jobs.Invalid):
                jobs.apply(self.db, {**command, "revision": rev})
            jobs.apply(self.db, {"op": "advance", "id": 1, "revision": rev, "job": None})
        command["revision"] = 3
        before = jobs.fetch(self.db, 1)
        for value in (None, {}, {"checked": [0], "extra": 1}, {"checked": [0, 0]},
                      {"checked": [1, True]}, {"checked": [0, 2]}, {"checked": [1]},
                      {"checked": []}, {"checked": "ok"}, {"checked": [-1, 0]}):
            with self.assertRaises(jobs.Invalid):
                jobs.apply(self.db, {**command, "job": value})
        self.assertEqual(jobs.fetch(self.db, 1), before)
        done = jobs.apply(self.db, command)
        self.assertEqual(done["stage"], 3)
        self.assertEqual(done["revision"], 4)
        self.assertEqual(done["events"][0]["event"], "done")
        self.assertEqual(done["lines"], before["lines"])
        self.assertEqual(done["total"], before["total"])
        self.assertNotIn("checked", str(done))
        with self.assertRaises(jobs.Conflict):
            jobs.apply(self.db, command)

    def test_only_one_of_many_tabs_can_finish_the_same_revision(self):
        jobs.apply(self.db, self.create)
        for rev in (1, 2):
            jobs.apply(self.db, {"op": "advance", "id": 1, "revision": rev, "job": None})
        command = {"op": "handover", "id": 1, "revision": 3, "job": {"checked": [0]}}

        def complete(_):
            try:
                jobs.apply(self.db, command)
                return True
            except jobs.Conflict:
                return False

        with ThreadPoolExecutor(max_workers=8) as pool:
            self.assertEqual(sum(pool.map(complete, range(16))), 1)
        result = jobs.fetch(self.db, 1)
        self.assertEqual(result["stage"], 3)
        self.assertEqual(len(result["events"]), 4)

    def test_field_copy_excludes_parties_rates_discounts_and_free_notes(self):
        jobs.apply(self.db, self.create)
        jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 1, "job": None})
        req = {"id": 1, "revision": 2, "kind": "work", "lang": "en", "checked": [0]}
        packet, marks = jobs.print_packet(self.db, req)
        self.assertEqual(set(packet), {"id", "revision", "title", "due", "lines"})
        self.assertEqual(set(packet["lines"][0]), {"name", "unit", "qty"})
        self.assertEqual(marks, {0})
        with self.assertRaises(jobs.Invalid):
            jobs.print_packet(self.db, {**req, "kind": "handover"})
        jobs.apply(self.db, {"op": "advance", "id": 1, "revision": 2, "job": None})
        with self.assertRaises(jobs.Conflict):
            jobs.print_packet(self.db, req)
        doc, _ = jobs.print_packet(self.db, {**req, "revision": 3, "kind": "handover"})
        self.assertEqual(set(doc) - set(packet), {"client", "supplier"})
