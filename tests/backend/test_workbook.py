import json
import unittest

from backend.config import SNAPSHOT_PATH
from backend.services import workbook as workbook_source
from fixtures import workbook


class ParserTests(unittest.TestCase):
    def test_placement_type_and_traits(self):
        data = workbook_source.parse_workbook(workbook())
        characters = {c["id"]: c for c in data["characters"]}
        self.assertEqual(len(characters), 5)
        storm = characters["storm"]
        self.assertEqual((storm["pve"], storm["pvp"], storm["type"]), ("Low Meta", None, "Blast"))
        self.assertEqual(storm["traits"], ["Support", "Easy PvE"])
        self.assertEqual(characters["sentry"]["pvp"], "High Meta")
        for key, group in [("wolverine", "beyond"), ("white-fox", "support"), ("okoye", "meme")]:
            self.assertEqual(characters[key]["group"], group)
            expected = None if group == "meme" else "Beyond Meta"
            self.assertEqual(characters[key]["pve"], expected)
            self.assertEqual(characters[key]["pvp"], expected)
        self.assertEqual(characters["storm"]["sourceRow"], 5)

    def test_editing_source_cell_changes_tier_without_changing_identity(self):
        before = next(c for c in workbook_source.parse_workbook(workbook())["characters"] if c["id"] == "storm")
        after = next(c for c in workbook_source.parse_workbook(workbook(storm_tier="D"))["characters"] if c["id"] == "storm")
        self.assertEqual(before["id"], after["id"])
        self.assertEqual(after["pve"], "High Meta")
        self.assertIsNone(after["pvp"])

    def test_unknown_layout_fails_explicitly(self):
        with self.assertRaisesRegex(ValueError, "layout changed"):
            workbook_source.parse_workbook(workbook(invalid=True))

    def test_real_snapshot_is_consistent(self):
        data = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
        characters = data["characters"]
        self.assertEqual(len(characters), len({c["id"] for c in characters}))
        self.assertEqual({c["type"] for c in characters}, {"Combat", "Blast", "Speed", "Universal"})
        for c in characters:
            if c["group"] == "pve":
                self.assertIn(c["pve"], workbook_source.TIERS)
                self.assertIsNone(c["pvp"])
            elif c["group"] == "pvp":
                self.assertIn(c["pvp"], workbook_source.TIERS)
                self.assertIsNone(c["pve"])
            elif c["group"] in {"beyond", "support"}:
                self.assertEqual(c["pve"], "Beyond Meta")
                self.assertEqual(c["pvp"], "Beyond Meta")
            else:
                self.assertIsNone(c["pve"])
                self.assertIsNone(c["pvp"])
