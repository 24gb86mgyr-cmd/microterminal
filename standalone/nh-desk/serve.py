#!/usr/bin/env python3
import argparse, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent
PORT=8765
ASSETS={"/capture.mjs":"capture.mjs","/":"index.html","/index.html":"index.html","/app.mjs":"app.mjs","/core.mjs":"core.mjs","/style.css":"style.css"}

class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,".mjs":"text/javascript"}
    def _allowed(self):
        return self.headers.get("Host") in (f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}") and urlsplit(self.path).path in ASSETS
    def translate_path(self,path):
        return str(ROOT/ASSETS.get(urlsplit(path).path,"__not_found__"))
    def do_GET(self):
        if not self._allowed(): self.send_error(404); return
        super().do_GET()
    def do_HEAD(self):
        if not self._allowed(): self.send_error(404); return
        super().do_HEAD()
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.send_header("Permissions-Policy","serial=(self)")
        super().end_headers()
    def list_directory(self,path):
        self.send_error(404)
        return None

if __name__=="__main__":
    parser = argparse.ArgumentParser(description="Run Night Heron on loopback only")
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--open", action="store_true", help="Open the default browser")
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        parser.error("Choose a port from 1024 to 65535.")
    try:
        server = ThreadingHTTPServer(("127.0.0.1",args.port), Handler)
    except OSError as exc:
        parser.error(f"Cannot bind port {args.port} ({exc}). Choose another with --port.")
    with server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Night Heron WEXP Desk: {url}", flush=True)
        if args.open:
            webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
