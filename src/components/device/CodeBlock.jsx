import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CodeBlock({ code, label = "Copy" }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      setCopied(false);
    }
  }

  return (
    <div className="relative min-w-0 max-w-full overflow-hidden rounded-sm border border-border bg-background/70">
      <button
        onClick={copy}
        aria-label={label}
        className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-sm border border-border bg-card px-1.5 py-1 text-[9px] tracking-[0.1em] text-muted-foreground transition-colors hover:text-primary"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "COPIED" : "COPY"}
      </button>
      <pre className="max-h-[360px] overflow-auto p-3 pr-16 num text-[10.5px] leading-relaxed text-muted-foreground">
        {code}
      </pre>
    </div>
  );
}