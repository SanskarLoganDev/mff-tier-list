"""Share a last-good dataset across requests and preserve an offline fallback."""

from datetime import datetime, timezone
import json
import threading
import time
from urllib.error import HTTPError
import xml.etree.ElementTree as ET
from zipfile import BadZipFile

from backend.config import CACHE_PATH, SNAPSHOT_PATH, REFRESH_SECONDS
from backend.services.google_sheets import download_sheet

class SheetStore:
    def __init__(self, cache_path=CACHE_PATH, snapshot_path=SNAPSHOT_PATH, fetch=download_sheet):
        self.cache_path, self.fetch = cache_path, fetch
        self.lock = threading.Lock()
        self.data, self.last_attempt, self.last_error = None, 0, None
        for path in (cache_path, snapshot_path):
            try:
                candidate = json.loads(path.read_text(encoding="utf-8"))
                if candidate.get("characters") and candidate.get("fetchedAt"):
                    self.data = candidate
                    break
            except (OSError, ValueError):
                pass

    def get(self, force=False):
        with self.lock:
            # One export per five minutes; manual refresh has a 30 second cooldown.
            cooldown = 30 if force else REFRESH_SECONDS
            if time.time() - self.last_attempt >= cooldown:
                self.last_attempt = time.time()
                try:
                    data = self.fetch()
                    self.cache_path.parent.mkdir(parents=True, exist_ok=True)
                    temporary = self.cache_path.with_suffix(".tmp")
                    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                    temporary.replace(self.cache_path)
                    self.data, self.last_error = data, None
                except (OSError, ValueError, BadZipFile, ET.ParseError, KeyError, IndexError) as error:
                    if isinstance(error, HTTPError) and error.code in (401, 403):
                        self.last_error = "The Google Sheet is no longer publicly readable. Showing the last saved copy."
                    elif isinstance(error, ValueError):
                        self.last_error = str(error)
                    else:
                        self.last_error = "Could not reach Google Sheets. Showing the last saved copy; try Refresh later."
                    print(f"Sheet sync: {type(error).__name__}: {error}", flush=True)
            if self.data is None:
                raise ValueError(self.last_error or "The sheet has not loaded yet. Please retry.")
            return {**self.data, "sync": {"state": "cached" if self.last_error else "live",
                    "message": self.last_error, "refreshSeconds": REFRESH_SECONDS,
                    "lastAttemptAt": datetime.fromtimestamp(self.last_attempt, timezone.utc).isoformat()}}
