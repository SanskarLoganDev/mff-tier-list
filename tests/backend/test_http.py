"""Check that reorganized frontend files and API routes are actually served."""

from html.parser import HTMLParser
from http.server import ThreadingHTTPServer
import json
import threading
import unittest
from unittest.mock import Mock
from urllib.error import HTTPError
from urllib.request import urlopen

from backend.http_server import make_handler


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and "src" in values:
            self.urls.append(values["src"])
        elif tag == "link" and values.get("rel") in {"stylesheet", "icon"}:
            self.urls.append(values["href"])


class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.store = Mock()
        handler = make_handler(cls.store)
        handler.log_message = lambda *args: None
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        cls.url = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def test_page_and_referenced_assets_load_from_frontend_folder(self):
        with urlopen(self.url) as response:
            self.assertEqual(response.status, 200)
            page = response.read().decode()
        assets = Assets()
        assets.feed(page)
        self.assertIn("/src/app.js", assets.urls)
        self.assertIn("/styles/main.css", assets.urls)
        for url in [*assets.urls, "/src/model.js"]:
            with self.subTest(url=url), urlopen(self.url + url) as response:
                self.assertEqual(response.status, 200)
                self.assertGreater(len(response.read()), 0)

    def test_api_still_returns_json_and_passes_refresh_option(self):
        self.store.reset_mock()
        self.store.get.return_value = {"version": "fixture", "characters": []}
        with urlopen(self.url + "/api/tier-list?refresh=1") as response:
            self.assertEqual(response.headers.get_content_type(), "application/json")
            self.assertEqual(json.load(response)["version"], "fixture")
        self.store.get.assert_called_once_with(force=True)

    def test_backend_data_and_project_files_are_not_public(self):
        for url in ["/backend/config.py", "/data/snapshot.json", "/AGENTS.md", "/../README.md"]:
            with self.subTest(url=url), self.assertRaises(HTTPError) as error:
                urlopen(self.url + url)
            self.assertEqual(error.exception.code, 404)
