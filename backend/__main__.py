"""Run the app with python -m backend, or use the root run.py launcher."""

import argparse
from http.server import ThreadingHTTPServer
import json

from backend.config import SNAPSHOT_PATH
from backend.http_server import make_handler
from backend.services.cache import SheetStore
from backend.services.google_sheets import download_sheet


def main(argv=None):
    parser = argparse.ArgumentParser(description="Serve the MFF Tier Atlas frontend and Google Sheets API.")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--snapshot", action="store_true", help="Update the bundled fallback from the live sheet, then exit")
    args = parser.parse_args(argv)
    if args.snapshot:
        data = download_sheet()
        SNAPSHOT_PATH.parent.mkdir(parents=True, exist_ok=True)
        SNAPSHOT_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"Saved {len(data['characters'])} characters from {data['version']}")
        return

    server = ThreadingHTTPServer((args.host, args.port), make_handler(SheetStore()))
    print(f"MFF Tier Atlas: http://{args.host}:{args.port} (Ctrl+C to stop)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
