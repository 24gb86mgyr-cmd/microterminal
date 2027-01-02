import threading
import unittest
from http.client import HTTPConnection
from serve import ASSETS, Handler, ThreadingHTTPServer


class DeskTest(unittest.TestCase):
    def setUp(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.addCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        self.port = server.server_port

    def get(self, path, **headers):
        client = HTTPConnection("127.0.0.1", self.port, timeout=3)
        self.addCleanup(client.close)
        client.request("GET", path, headers=headers)
        return client.getresponse()

    def test_assets(self):
        for path in ASSETS:
            r = self.get(path)
            self.assertEqual(r.status, 200)
            self.assertIn("connect-src 'none'", r.getheader("Content-Security-Policy"))
            self.assertEqual(r.getheader("Cache-Control"), "no-store")
            self.assertTrue(r.read())

    def test_boundaries(self):
        self.assertEqual(self.get("/", Host="untrusted.example").status, 404)
        for path in ("/serve.py", "/.git/config", "/../README.md", "/api/send"):
            self.assertEqual(self.get(path).status, 404)
