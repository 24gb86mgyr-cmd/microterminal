// Talks to the local NIGHT HERON agent (nightheron_agent.py) that relays calls to the Launcher.

const DEFAULT_AGENT = "http://127.0.0.1:8765";

export function agentBase(url) {
  const clean = String(url || "").trim().replace(/\/+$/, "");
  return clean || DEFAULT_AGENT;
}

async function call(base, path, options = {}, timeout = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(agentBase(base) + path, { ...options, signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok && data.ok !== false,
      status: res.status,
      data,
      error: data.error || (res.ok ? "" : `agent returned ${res.status}`),
    };
  } catch (err) {
    return { ok: false, status: 0, data: {}, error: "agent unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

export function agentPing(base) {
  return call(base, "/ping", {}, 3000);
}

export function agentApps(base) {
  return call(base, "/apps", {}, 10000);
}

export function agentLaunch(base, label) {
  return call(
    base,
    "/launch",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label }) },
    20000
  );
}