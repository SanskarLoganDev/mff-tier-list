import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from backend.services.cache import SheetStore
from backend.services import workbook as workbook_source
from fixtures import workbook


class CacheTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.cache = Path(self.directory.name) / "cache.json"
        self.snapshot = Path(self.directory.name) / "snapshot.json"
        self.data = workbook_source.parse_workbook(workbook())
        self.snapshot.write_text(json.dumps(self.data), encoding="utf-8")

    def test_live_success_is_cached_and_cooldown_prevents_repeat_downloads(self):
        fetch = unittest.mock.Mock(return_value=self.data)
        store = SheetStore(self.cache, self.snapshot, fetch)
        with patch("backend.services.cache.time.time", return_value=1000):
            self.assertEqual(store.get()["sync"]["state"], "live")
            store.get(force=True)
            store.get()
        fetch.assert_called_once()
        self.assertEqual(json.loads(self.cache.read_text(encoding="utf-8"))["characters"], self.data["characters"])

    def test_failed_refresh_keeps_last_success_and_reports_cached(self):
        fetch = unittest.mock.Mock(side_effect=[self.data, OSError("network unavailable")])
        store = SheetStore(self.cache, self.snapshot, fetch)
        with patch("backend.services.cache.time.time", return_value=1000):
            first = store.get()
        with patch("backend.services.cache.time.time", return_value=1400):
            second = store.get()
        self.assertEqual(second["characters"], first["characters"])
        self.assertEqual(second["sync"]["state"], "cached")
        self.assertIn("Could not reach", second["sync"]["message"])

    def test_offline_first_run_uses_bundled_copy(self):
        store = SheetStore(self.cache, self.snapshot, unittest.mock.Mock(side_effect=OSError("offline")))
        result = store.get()
        self.assertEqual(result["characters"], self.data["characters"])
        self.assertEqual(result["sync"]["state"], "cached")

    def test_recovery_returns_to_live(self):
        store = SheetStore(self.cache, self.snapshot, unittest.mock.Mock(side_effect=[OSError("offline"), self.data]))
        with patch("backend.services.cache.time.time", return_value=1000):
            self.assertEqual(store.get()["sync"]["state"], "cached")
        with patch("backend.services.cache.time.time", return_value=1400):
            self.assertEqual(store.get()["sync"]["state"], "live")
