"""Project paths and Google Sheets connection settings."""

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIR = PROJECT_ROOT / "frontend"
SHEET_ID = "1H0Hcl9oVZV9gA266xkJAqPv5bD1qwqhC5NeVbLj_-FE"
SHEET_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit#gid=1415561516"
EXPORT_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=xlsx"
CACHE_PATH = PROJECT_ROOT / ".cache" / "sheet.json"
SNAPSHOT_PATH = PROJECT_ROOT / "data" / "snapshot.json"
REFRESH_SECONDS = 300
