// Generates the local agent that sits between this dashboard and a Launcher 3.0.
// The page cannot call the device itself (HTTPS page, plain-HTTP device on the LAN),
// so the agent runs on the user's machine, holds the device session, and exposes a
// small control API on loopback the browser is allowed to reach.

function baseUrl(host) {
  const clean = String(host || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  return `http://${clean || "172.20.10.2"}`;
}

function py(value) {
  return String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function buildAgentScript({ host, user, password, port, remotePath, feedUrl, interval }) {
  const seconds = Math.min(3600, Math.max(10, Number(interval) || 30));
  const agentPort = Math.min(65535, Math.max(1024, Number(port) || 8765));
  const path = String(remotePath || "").trim() || "/nightheron.txt";

  return `#!/usr/bin/env python3
# NIGHT HERON agent for Launcher 3.0 - Python 3, no extra packages.
# Run it on a computer on the device Wi-Fi, then use the Launcher page:
#   python3 nightheron_agent.py
# Keep the window open while you drive the device from the dashboard.

import http.cookiejar
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LAUNCHER = "${baseUrl(host)}"
WEB_USER = "${py(user || "admin")}"
WEB_PASS = "${py(password || "launcher")}"
AGENT_PORT = ${agentPort}
REMOTE_FILE = "${py(path)}"
FEED_URL = "${py(feedUrl)}"
INTERVAL = ${seconds}

jar = http.cookiejar.CookieJar()
device = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
lock = threading.Lock()


def login():
    body = urllib.parse.urlencode({"username": WEB_USER, "password": WEB_PASS}).encode()
    with device.open(LAUNCHER + "/login", body, timeout=10) as res:
        return res.status < 400


def device_call(path, data=None):
    """Calls the device, re-authenticating once if the session cookie expired."""
    url = LAUNCHER + path
    with lock:
        try:
            with device.open(url, data, timeout=20) as res:
                return res.status, res.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as err:
            text = err.read().decode("utf-8", "replace")
            if err.code != 401:
                return err.code, text
        login()
        with device.open(url, data, timeout=20) as res:
            return res.status, res.read().decode("utf-8", "replace")


def device_apps():
    status, body = device_call("/systeminfo")
    if status >= 400:
        raise RuntimeError(body.strip() or ("HTTP " + str(status)))
    info = json.loads(body)
    return {
        "ok": True,
        "version": info.get("VERSION"),
        "sd": info.get("SD", {}),
        "apps": info.get("APPS", []),
    }


def launch_app(label):
    status, body = device_call("/bootapp?label=" + urllib.parse.quote(label))
    return status < 400, body.strip()


def render(rows):
    stamp = datetime.now().strftime("%H:%M")
    lines = ["NIGHT HERON  " + stamp, "--------------------"]
    for row in rows:
        lines.append("%-6s %8.2f %+7.2f%%" % (
            row.get("s", "----"), float(row.get("p") or 0), float(row.get("c") or 0)
        ))
    return "\\n".join(lines) + "\\n"


def push_loop():
    while True:
        try:
            req = urllib.request.Request(FEED_URL, headers={"User-Agent": "NIGHT HERON-agent"})
            with urllib.request.urlopen(req, timeout=20) as res:
                rows = json.load(res).get("d", [])
            status, body = device_call(
                "/editfile?name=" + urllib.parse.quote(REMOTE_FILE),
                data=render(rows).encode("utf-8"),
            )
            print("push", status, body[:40])
        except Exception as err:
            print("push failed:", err)
        time.sleep(INTERVAL)


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def _json(self, payload, status=200):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self._cors()
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/ping":
                self._json({"ok": True, "launcher": LAUNCHER})
            elif path == "/apps":
                self._json(device_apps())
            elif path == "/reboot":
                status, body = device_call("/reboot")
                self._json({"ok": status < 400, "message": body.strip()})
            else:
                self._json({"ok": False, "error": "unknown path"}, 404)
        except Exception as err:
            self._json({"ok": False, "error": str(err)}, 502)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        length = int(self.headers.get("Content-Length") or 0)
        try:
            payload = json.loads(self.rfile.read(length) or b"{}") if length else {}
        except Exception:
            payload = {}
        try:
            if path == "/launch":
                label = str(payload.get("label") or "").strip()
                if not label:
                    return self._json({"ok": False, "error": "label required"}, 400)
                ok, message = launch_app(label)
                self._json({"ok": ok, "message": message}, 200 if ok else 502)
            elif path == "/reboot":
                status, body = device_call("/reboot")
                self._json({"ok": status < 400, "message": body.strip()})
            else:
                self._json({"ok": False, "error": "unknown path"}, 404)
        except Exception as err:
            self._json({"ok": False, "error": str(err)}, 502)

    def log_message(self, *args):
        pass


def main():
    try:
        login()
        print("signed in to " + LAUNCHER)
    except Exception as err:
        print("Launcher not reachable yet: " + str(err))
    if FEED_URL:
        threading.Thread(target=push_loop, daemon=True).start()
    server = ThreadingHTTPServer(("127.0.0.1", AGENT_PORT), Handler)
    print("NIGHT HERON agent on http://127.0.0.1:" + str(AGENT_PORT) + "  ->  " + LAUNCHER)
    print("Leave this running, then use the Launcher page in the dashboard.")
    server.serve_forever()


if __name__ == "__main__":
    main()
`;
}

export function buildReadBack({ host, user, password, remotePath }) {
  const url = baseUrl(host);
  const path = String(remotePath || "").trim() || "/nightheron.txt";
  return `curl -s -c /tmp/launcher.jar \\
  -d "username=${user || "admin"}&password=${password || "launcher"}" \\
  ${url}/login -o /dev/null && \\
curl -s -b /tmp/launcher.jar "${url}/editfile?name=${path}"`;
}

export function agentPort(agentUrl) {
  const match = String(agentUrl || "").match(/:(\d{2,5})/);
  return match ? Number(match[1]) : 8765;
}