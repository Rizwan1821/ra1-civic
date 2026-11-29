import base64
import io
import tempfile
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace

from PIL import Image
from run import Civic, photo


class CivicTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = Civic(Path(tmp.name), SimpleNamespace(demo=False))
        self.data = dict(
            client=str(uuid.uuid4()),
            category="Road",
            title="Loose slab",
            locality="Lane",
            lat=16.4341,
            lon=81.6981,
        )

    def test_queue_privacy_and_state_machine(self):
        act = self.app.action
        n = act("resident-a", "report", self.data)["id"]
        self.assertTrue(act("resident-a", "report", self.data)["replayed"])
        self.assertFalse(act("resident-b", "state", {})["issues"])
        with self.assertRaises(PermissionError):
            act("resident-b", "transition", {"id": n, "state": "Open"})
        with self.assertRaises(ValueError):
            act("moderator", "transition", {"id": n, "state": "Resolved"})
        act("moderator", "transition", {"id": n, "state": "Open"})
        self.assertEqual(
            act("resident-b", "nearby", self.data)["issues"][0]["lat"], 16.434
        )
        for _ in range(2):
            act("resident-b", "support", {"id": n})
        self.assertEqual(act("resident-a", "export", {})["issues"][0]["supporters"], 1)
        with self.assertRaises(ValueError):
            act("resident-a", "report", self.data | {"title": "Changed"})

    def test_photo_removes_metadata(self):
        buf = io.BytesIO()
        im = Image.new("RGB", (20, 20))
        exif = Image.Exif()
        exif[270] = "private-label"
        im.save(buf, "JPEG", exif=exif)
        cleaned = photo(base64.b64encode(buf.getvalue()).decode())
        self.assertNotIn(b"private-label", cleaned)
        self.assertEqual(len(Image.open(io.BytesIO(cleaned)).getexif()), 0)
