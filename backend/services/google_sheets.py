"""Download the public Google workbook without modifying the shared sheet."""

from urllib.request import Request, urlopen

from backend.config import EXPORT_URL
from backend.services.workbook import parse_workbook

def download_sheet():
    request = Request(EXPORT_URL, headers={"User-Agent": "MFF-Tier-Atlas/1.0"})
    with urlopen(request, timeout=35) as response:
        content = response.read(25 * 1024 * 1024 + 1)
    if len(content) > 25 * 1024 * 1024:
        raise ValueError("The workbook exceeds the 25 MB download limit.")
    return parse_workbook(content)
