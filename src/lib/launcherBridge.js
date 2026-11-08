// Builds the local bridge that carries the device feed onto a Launcher 3.0 SD card.
// The browser cannot call the device directly (this page is HTTPS, the Launcher serves
// plain HTTP on the LAN), so the script runs on the user's own machine instead.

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

export function buildBridgeScript({ host, user, password, remotePath, feedUrl, interval }) {
  const seconds = Math.min(3600, Math.max(10, Number(interval) || 30));
  const path = String(remotePath || "").trim() || "/tapline.txt";

  return `#!/usr/bin/env python3
# TAPELINE -> Launcher 3.0 bridge. Python 3, no extra packages.
# Run it on a computer on the same Wi-Fi as the device:
#   python3 tapline_bridge.py          loopt, pushing every ${seconds}s
#   python3 tapline_bridge.py --once   one push, then exit

import http.cookiejar
import json
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime

LAUNCHER = "${baseUrl(host)}"
WEB_USER = "${py(user || "admin")}"
WEB_PASS = "${py(password || "launcher")}"
REMOTE_FILE = "${py(path)}"
FEED_URL = "${py(feedUrl)}"
INTERVAL = ${seconds}

jar = http.cookiejar.CookieJar()
device = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def login():
    body = urllib.parse.urlencode({"username": WEB_USER, "password": WEB_PASS}).encode()
    with device.open(LAUNCHER + "/login", body, timeout=10) as res:
        return res.status < 400


def device_info():
    with device.open(LAUNCHER + "/systeminfo", timeout=10) as res:
        data = json.load(res)
    sd = data.get("SD", {})
    print("Launcher " + str(data.get("VERSION", "?")) + " | SD free " + str(sd.get("free", "?")))
    for app in data.get("APPS", [])[:6]:
        print("  app: " + str(app.get("name") or app.get("label")))


def quotes():
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": "TAPELINE-bridge"})
    with urllib.request.urlopen(req, timeout=15) as res:
        return json.load(res).get("d", [])


def render(rows):
    stamp = datetime.now().strftime("%H:%M")
    lines = ["TAPELINE  " + stamp, "--------------------"]
    for row in rows:
        lines.append("%-6s %8.2f %+7.2f%%" % (
            row.get("s", "----"), float(row.get("p") or 0), float(row.get("c") or 0)
        ))
    return "\\n".join(lines) + "\\n"


def push(text):
    url = LAUNCHER + "/editfile?name=" + urllib.parse.quote(REMOTE_FILE)
    req = urllib.request.Request(url, data=text.encode("utf-8"), method="POST")
    with device.open(req, timeout=15) as res:
        return res.read().decode("utf-8", "replace").strip()


def main():
    once = "--once" in sys.argv
    try:
        login()
        device_info()
    except Exception as err:
        print("cannot reach the Launcher at " + LAUNCHER + ": " + str(err))
        return 1
    while True:
        try:
            rows = quotes()
            if not rows:
                print("feed returned no rows")
            else:
                print(datetime.now().strftime("%H:%M:%S") + " -> " + REMOTE_FILE + " " + push(render(rows)))
        except Exception as err:
            print("push failed: " + str(err) + " - logging in again")
            try:
                login()
            except Exception:
                pass
        if once:
            return 0
        time.sleep(INTERVAL)


if __name__ == "__main__":
    sys.exit(main())
`;
}

export function buildReadBack({ host, user, password, remotePath }) {
  const url = baseUrl(host);
  const path = String(remotePath || "").trim() || "/tapline.txt";
  return `curl -s -c /tmp/launcher.jar \\
  -d "username=${user || "admin"}&password=${password || "launcher"}" \\
  ${url}/login -o /dev/null && \\
curl -s -b /tmp/launcher.jar "${url}/editfile?name=${path}"`;
}