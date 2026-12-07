import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { FileCode2, Github, Lock } from "lucide-react";
import CodeBlock from "@/components/device/CodeBlock";
import { fmtBytes } from "@/lib/firmwareReleases";
import { fmtTime } from "@/lib/format";

// Read-only view of the source repository: the tree, the head commit, and the
// text of any file, straight from GitHub.
export default function RepoSource() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    let alive = true;
    base44.functions
      .invoke("repoSource", {})
      .then((res) => {
        if (alive) setSummary(res.data);
      })
      .catch((err) => {
        if (alive) setError(err?.response?.data?.error || "The repository could not be read.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function show(path) {
    if (open === path) {
      setOpen("");
      setFile(null);
      return;
    }
    setOpen(path);
    setFile(null);
    setFileError("");
    try {
      const res = await base44.functions.invoke("repoSource", { path });
      setFile(res.data);
    } catch (err) {
      setFileError(err?.response?.data?.error || "That file could not be read.");
    }
  }

  return (
    <section className="mt-6 rounded-md border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Github className="h-3.5 w-3.5 text-muted-foreground" />
          <h2 className="label-xs">Source · GitHub</h2>
        </div>
        <span className="num flex min-w-0 items-center gap-1.5 truncate text-[10px] text-muted-foreground">
          {summary?.repo?.private && <Lock className="h-3 w-3" />}
          {summary?.repo?.name || "24gb86mgyr-cmd/M5_Bloomberg_Terminal"}
          <span className="text-muted-foreground/60">{summary?.repo?.branch || "main"}</span>
        </span>
      </header>

      {loading && <div className="h-24 animate-pulse bg-secondary/40" />}

      {error && <p className="px-4 py-3 text-[11.5px] text-down">{error}</p>}

      {summary && (
        <div className="grid min-w-0 gap-4 p-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div className="min-w-0">
            {summary.commit && (
              <div className="mb-3 rounded-sm border border-border/70 bg-background px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="num text-[10px] text-primary">{summary.commit.sha}</span>
                  <span className="num text-[9px] text-muted-foreground">{fmtTime(summary.commit.at)}</span>
                </div>
                <p className="mt-1 truncate text-[11px] text-foreground" title={summary.commit.message}>
                  {summary.commit.message}
                </p>
              </div>
            )}

            <ul className="max-h-[300px] min-w-0 overflow-auto">
              {(summary.files || []).map((item) => (
                <li key={item.path}>
                  <button
                    type="button"
                    onClick={() => show(item.path)}
                    className={`flex w-full items-center justify-between gap-2 rounded-sm px-1.5 py-1 text-left transition-colors hover:bg-secondary ${
                      open === item.path ? "bg-secondary text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <FileCode2 className="h-3 w-3 shrink-0 opacity-60" />
                      <span className="num truncate text-[10.5px]">{item.path}</span>
                    </span>
                    <span className="num shrink-0 text-[9px] opacity-60">{fmtBytes(item.size)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            {!open && (
              <p className="text-[11.5px] text-muted-foreground">
                Pick a file to read it. The firmware sketch and its core header live under{" "}
                <span className="num text-foreground">firmware/MicroTerminal</span>.
              </p>
            )}
            {open && !file && !fileError && <div className="h-24 animate-pulse rounded-sm bg-secondary/40" />}
            {fileError && <p className="text-[11.5px] text-down">{fileError}</p>}
            {file && <CodeBlock code={file.text} filename={file.path.split("/").pop()} />}
          </div>
        </div>
      )}
    </section>
  );
}