import React from "react";
import { Download, Terminal } from "lucide-react";
import CodeBlock from "@/components/device/CodeBlock";
import { fmtTime } from "@/lib/format";

function save(name, code) {
  const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ExportFiles({ pkg }) {
  if (!pkg) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-md border border-dashed border-border bg-card/40 px-6 py-10 text-center">
        <Terminal className="h-5 w-5 text-muted-foreground" />
        <p className="mt-2 max-w-[36ch] text-[12px] leading-relaxed text-muted-foreground">
          Nothing generated yet. Set the network, then generate the package — the sketch, the build script and the
          manifest appear here, ready to download.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="label-xs">Package {pkg.tag}</div>
          <p className="num mt-0.5 text-[10px] text-muted-foreground">
            {pkg.files.length} files · generated {fmtTime(pkg.generatedAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => pkg.files.forEach((file, index) => setTimeout(() => save(file.name, file.code), index * 250))}
          className="flex items-center gap-1.5 rounded-sm border border-primary/50 px-2.5 py-1.5 text-[10px] tracking-[0.12em] text-primary transition-colors hover:bg-primary/10"
        >
          <Download className="h-3 w-3" /> DOWNLOAD ALL
        </button>
      </div>

      {pkg.files.map((file) => (
        <div key={file.name} className="min-w-0">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="num text-[11px] text-foreground">{file.name}</span>
            <span className="num text-[10px] text-muted-foreground">{(file.code.length / 1024).toFixed(1)} KB</span>
          </div>
          <CodeBlock code={file.code} label={`Copy ${file.name}`} filename={file.name} />
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{file.note}</p>
        </div>
      ))}
    </div>
  );
}