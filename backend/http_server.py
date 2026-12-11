"""Serve the frontend allowlist and the read-only tier-list API."""

from http.server import BaseHTTPRequestHandler
import json
from urllib.parse import urlsplit

from backend.config import FRONTEND_DIR

STATIC = {
    "/": ("index.html", "text/html"),
    "/index.html": ("index.html", "text/html"),
    "/src/app.js": ("src/app.js", "text/javascript"),
    "/src/model.js": ("src/model.js", "text/javascript"),
    "/styles/main.css": ("styles/main.css", "text/css"),
    "/favicon.svg": ("public/favicon.svg", "image/svg+xml"),
    # Existing tabs can still request the asset URLs used before reorganization.
    "/app.js": ("src/app.js", "text/javascript"),
    "/model.js": ("src/model.js", "text/javascript"),
    "/styles.css": ("styles/main.css", "text/css"),
}


def make_handler(store):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlsplit(self.path)
            if url.path == "/api/tier-list":
                try:
                    body = json.dumps(store.get(force=url.query == "refresh=1"), ensure_ascii=False).encode()
                    self.send_body(200, body, "application/json")
                except ValueError as error:
                    self.send_body(503, json.dumps({"error": str(error)}).encode(), "application/json")
            elif url.path in STATIC:
                name, mime = STATIC[url.path]
                self.send_body(200, (FRONTEND_DIR / name).read_bytes(), mime)
            else:
                self.send_error(404)

        def send_body(self, status, body, mime):
            self.send_response(status)
            self.send_header("Content-Type", f"{mime}; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store" if mime == "application/json" else "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)
    return Handler
