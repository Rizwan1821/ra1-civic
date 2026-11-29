import tempfile
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace

from run import Civic


class ModerationTests(unittest.TestCase):
    def test_rejected_report_stays_private(self):
        with tempfile.TemporaryDirectory() as t:
            a = Civic(Path(t), SimpleNamespace(demo=False)).action
            data = dict(
                client=str(uuid.uuid4()),
                category="Waste",
                title="Bin",
                locality="Station",
                lat=16.2,
                lon=81.2,
            )
            num = a("resident-a", "report", data)["id"]
            a(
                "moderator",
                "transition",
                {"id": num, "state": "Rejected", "note": "Fixture"},
            )
            self.assertFalse(a("resident-b", "export", {})["issues"])
            with self.assertRaises(ValueError):
                a("resident-b", "detail", {"id": num})
            self.assertEqual(
                a("resident-a", "detail", {"id": num})["history"][-1]["state"],
                "Rejected",
            )
