"""Read source values, type fills, portrait URLs and original ranking order."""

from datetime import datetime, timezone
import io
import posixpath
import re
import unicodedata
import xml.etree.ElementTree as ET
from zipfile import ZipFile

from backend.config import SHEET_URL

NS = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
TYPES = {"DC615E": "Combat", "95B3D7": "Blast", "74CA7C": "Speed", "CCC0DA": "Universal"}
TRAITS = {"🤝": "Support", "🧩": "Needs artifact", "👑": "Leadership", "📆": "Seasonal uniform",
          "😈": "Easy PvE", "🔨": "PvP marker", "☢": "No T4 needed", "🎯": "ABX / ABL", "*": "Source footnote"}
TIERS = ["Useable", "Useful", "Low Meta", "High Meta", "Beyond Meta"]


def character_id(name):
    """A source-name key survives moving the character to another tier or row."""
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def read_workbook(content):
    """Extract values and original cell fills; never evaluate workbook formulas."""
    with ZipFile(io.BytesIO(content)) as archive:
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            tree = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            strings = ["".join(item.itertext()) for item in tree]
        styles = ET.fromstring(archive.read("xl/styles.xml"))
        fills = []
        for fill in styles.find("s:fills", NS):
            color = fill.find("s:patternFill/s:fgColor", NS)
            fills.append(color.get("rgb", "")[-6:].upper() if color is not None else "")
        style_types = [TYPES.get(fills[int(x.get("fillId", 0))], "Unknown")
                       for x in styles.find("s:cellXfs", NS)]
        relations = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        paths = {r.get("Id"): posixpath.normpath(posixpath.join("xl", r.get("Target"))).lstrip("/")
                 if not r.get("Target").startswith("/") else r.get("Target").lstrip("/")
                 for r in relations}
        book = ET.fromstring(archive.read("xl/workbook.xml"))
        sheets = {}
        for sheet in book.find("s:sheets", NS):
            if sheet.get("name") not in {"TIER LIST", "CHARINDEX", "CHAMP BUILDING"}:
                continue
            tree = ET.fromstring(archive.read(paths[sheet.get(f"{{{REL_NS}}}id")]))
            cells = {}
            for cell in tree.findall("s:sheetData/s:row/s:c", NS):
                value = cell.findtext("s:v", default="", namespaces=NS)
                if cell.get("t") == "s":
                    value = strings[int(value)] if value else ""
                elif cell.get("t") == "inlineStr":
                    value = "".join(cell.find("s:is", NS).itertext())
                if cell.get("t") == "e":
                    value = ""  # Broken helper formulas are not character metadata.
                cells[cell.get("r")] = {"value": value, "type": style_types[int(cell.get("s", 0))]}
            sheets[sheet.get("name")] = cells
    return sheets


def parse_workbook(content):
    sheets = read_workbook(content)
    cells = sheets.get("TIER LIST", {})
    value = lambda address: cells.get(address, {}).get("value", "").strip()
    header_row = next((r for r in range(1, 20) if value(f"D{r}").upper() == "HIGH META (PVE)"), None)
    expected = ["Useable", "Useful", "Low Meta", "High Meta (PVE)", "Beyond Meta",
                "High Meta (PVP)", "Low Meta", "Useful", "Useable"]
    if header_row is None or [value(f"{col}{header_row}").lower() for col in "ABCDEFGHI"] != [h.lower() for h in expected]:
        raise ValueError("The source tier-list layout changed. The last good copy has been kept.")

    # Metadata is supplementary. The main tier sheet always owns placement and type.
    portraits = {}
    for sheet_name, name_cols, image_col, first_row in [
        ("CHARINDEX", ["B", "C", "E"], "K", 2),
        ("CHAMP BUILDING", ["C"], "AD", 4),
    ]:
        metadata = sheets.get(sheet_name, {})
        rows = {int(re.search(r"\d+", address).group()) for address in metadata}
        for row in sorted(rows):
            if row < first_row:
                continue
            image = metadata.get(f"{image_col}{row}", {}).get("value", "")
            if not image.startswith("https://"):
                continue
            for col in name_cols:
                name = metadata.get(f"{col}{row}", {}).get("value", "")
                if name:
                    portraits.setdefault(character_id(name), image)

    max_row = max((int(re.search(r"\d+", address).group()) for address in cells), default=0)
    characters = []
    for column, header in zip("ABCDEFGHI", expected):
        group = "pve" if column < "E" else "pvp" if column > "E" else "beyond"
        tier = header.split(" (")[0]
        for row in range(header_row + 1, max_row + 1):
            address = f"{column}{row}"
            raw = value(address)
            if not raw:
                continue
            if raw == "Support Beyond Meta":
                group, tier = "support", "Beyond Meta"
                continue
            if raw == "Meme Tier":
                group, tier = "meme", "Meme Tier"
                continue
            # Remove only known markers, keeping punctuation in names intact.
            name = raw
            for marker in TRAITS:
                name = name.replace(marker, "")
            name = " ".join(name.replace("\ufe0f", "").split())
            key = character_id(name)
            characters.append({"id": key, "name": name, "type": cells[address]["type"],
                               "group": group, "sourceTier": tier, "sourceCell": address,
                               "sourceRow": row,
                               "pve": tier if group in {"pve", "beyond", "support"} else None,
                               "pvp": tier if group in {"pvp", "beyond", "support"} else None,
                               "traits": [label for marker, label in TRAITS.items() if marker in raw],
                               "raw": raw, "portrait": portraits.get(key)})
    if not characters or len({c["id"] for c in characters}) != len(characters):
        raise ValueError("The source has missing or duplicate character names; the last good copy has been kept.")
    return {"version": value("A1"), "sourceUrl": SHEET_URL, "characters": characters,
            "fetchedAt": datetime.now(timezone.utc).isoformat(), "tiers": TIERS}
