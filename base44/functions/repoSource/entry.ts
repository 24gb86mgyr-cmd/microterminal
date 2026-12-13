import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// The repository the desk reads as its source of truth: firmware, docs and the
// web prototype. Private repo — the token comes from the GitHub connector.
const REPO = "24gb86mgyr-cmd/M5_Bloomberg_Terminal";
const BRANCH = "main";
const MAX_FILE = 200000;

const json = (body, status = 200) => Response.json(body, { status });

// A file path is encoded one segment at a time with encodeURIComponent, never
// with encodeURI: encodeURI leaves ? & = # alone, so a crafted path could append
// its own query parameters (a different ref) to the request URL. Reserved
// characters and dot segments are refused outright, and each remaining segment
// is encoded so the path stays inside the URL's path and cannot alter the query.
function contentPath(path) {
  if (typeof path !== "string") return null;
  const segments = path.split("/").filter((segment) => segment.length > 0);
  if (!segments.length) return null;
  for (const segment of segments) {
    if (segment === "." || segment === ".." || /[?#&=]/.test(segment)) return null;
  }
  return segments.map((segment) => encodeURIComponent(segment)).join("/");
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return json({ error: 'Unauthorized' }, 401);

    const { path } = await req.json().catch(() => ({}));
    const { accessToken } = await base44.asServiceRole.connectors.getConnection("github");
    // GitHub refuses requests without a User-Agent (403) — the edge runtime sends none.
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "MicroTerminal-Desk",
    };
    const api = `https://api.github.com/repos/${REPO}`;

    if (path) {
      const encoded = contentPath(path);
      if (!encoded) {
        return json({ error: 'A valid file path is required' }, 400);
      }
      const raw = await fetch(`${api}/contents/${encoded}?ref=${BRANCH}`, {
        headers: { ...headers, Accept: "application/vnd.github.raw" },
        signal: AbortSignal.timeout(15000),
      });
      if (raw.status === 404) return json({ error: 'Not found' }, 404);
      if (!raw.ok) return json({ error: `GitHub answered ${raw.status}` }, 502);
      const text = await raw.text();
      if (text.length > MAX_FILE) return json({ error: 'That file is too large to show here' }, 413);
      return json({ path, text });
    }

    const [repoRes, treeRes, commitRes] = await Promise.all([
      fetch(api, { headers, signal: AbortSignal.timeout(15000) }),
      fetch(`${api}/git/trees/${BRANCH}?recursive=1`, { headers, signal: AbortSignal.timeout(15000) }),
      fetch(`${api}/commits?per_page=1`, { headers, signal: AbortSignal.timeout(15000) }),
    ]);
    if (!repoRes.ok) return json({ error: `GitHub answered ${repoRes.status}` }, 502);

    const repo = await repoRes.json();
    const tree = treeRes.ok ? await treeRes.json() : { tree: [] };
    const commits = commitRes.ok ? await commitRes.json() : [];
    const head = commits[0];

    return json({
      repo: {
        name: repo.full_name,
        branch: repo.default_branch || BRANCH,
        private: repo.private,
        pushed_at: repo.pushed_at,
      },
      commit: head
        ? {
            sha: String(head.sha || "").slice(0, 7),
            message: String(head.commit?.message || "").split("\n")[0],
            at: head.commit?.author?.date || null,
          }
        : null,
      files: (tree.tree || [])
        .filter((node) => node.type === "blob")
        .map((node) => ({ path: node.path, size: node.size || 0 }))
        .sort((a, b) => a.path.localeCompare(b.path)),
    });
  } catch (error) {
    return json({ error: error.message }, 500);
  }
}