import React, { useMemo } from "react";
import { Share2 } from "lucide-react";
import CodeBlock from "@/components/device/CodeBlock";
import { buildC5MeshSketch, C5_MESH_FILE, meshKeys } from "@/lib/c5Mesh";
import { fmtTime } from "@/lib/format";

// The ESP-BLE-Mesh half of the C5: keys derived from the desk's mesh
// passphrase, a vendor model, and the relay that turns a heard frame into a
// telemetry reading this page can show.
export default function C5MeshCard({ device }) {
  const mesh = device?.mesh || {};
  const keys = useMemo(() => meshKeys(mesh.psk), [mesh.psk]);

  const code = useMemo(
    () =>
      buildC5MeshSketch({
        deviceKey: device?.device_key,
        ssid: device?.wifi_ssid,
        pass: device?.wifi_pass,
        baseUrl: typeof window !== "undefined" ? window.location.origin : "",
        nodeName: mesh.node_name || device?.name,
        psk: mesh.psk,
        region: mesh.region,
        preset: mesh.preset,
        channelName: mesh.channel_name,
      }),
    [device, mesh]
  );

  const reading = device?.telemetry?.mesh;
  const data = reading?.data || {};

  const rows = [
    { label: "Node", value: mesh.node_name || device?.name || "—" },
    { label: "Region", value: mesh.region || "—" },
    { label: "Preset", value: mesh.preset || "—" },
    { label: "Channel", value: mesh.channel_name || "—" },
    { label: "Net key", value: `${keys.netHex.slice(0, 8)}…` },
    { label: "App key", value: `${keys.appHex.slice(0, 8)}…` },
    { label: "Group", value: `0x${keys.group.toString(16).toUpperCase()}` },
  ];

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <header className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs flex items-center gap-1.5">
          <Share2 className="h-3 w-3 text-primary" /> ESP-BLE-Mesh bridge · C5
        </h2>
        <span className={`num text-[10px] ${reading ? "text-up" : "text-muted-foreground"}`}>
          {reading ? `HEARD ${fmtTime(reading.at)}` : "NO FRAMES"}
        </span>
      </header>

      <div className="grid gap-3 border-b border-border/70 px-3.5 py-3 sm:grid-cols-2">
        <dl className="space-y-1">
          {rows.slice(0, 4).map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-2">
              <dt className="text-[10.5px] text-muted-foreground">{row.label}</dt>
              <dd className="num truncate text-[10.5px] text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
        <dl className="space-y-1">
          {rows.slice(4).map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-2">
              <dt className="text-[10.5px] text-muted-foreground">{row.label}</dt>
              <dd className="num truncate text-[10.5px] text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="px-3.5 py-3">
        {reading ? (
          <div className="rounded-sm border border-border bg-screen px-2.5 py-2">
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">
                last frame · {String(data.node || "—")}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">
                {data.from ? `0x${Number(data.from).toString(16)}` : "—"} · op {data.op ?? "—"} · {data.bytes ?? 0} B
              </span>
            </div>
            <p className="num mt-1 break-words text-[11px] leading-relaxed text-screen-foreground">
              {data.text || "—"}
            </p>
          </div>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            No mesh frame on file. Provision the C5 with the keys above, publish to group{" "}
            <span className="num text-foreground">0x{keys.group.toString(16).toUpperCase()}</span>, and a heard vendor
            frame lands here as a <span className="num text-foreground">mesh</span> telemetry reading.
          </p>
        )}

        <div className="mt-3">
          <CodeBlock code={code} filename={C5_MESH_FILE} />
        </div>

        <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
          ESP-IDF, not Arduino — BLE Mesh is not in the Arduino core. Provision once with the net key (static OOB), bind
          the app key to element 0's vendor model, then set its publish address to the group. The UART verb{" "}
          <span className="num text-foreground">MESH SEND &lt;text&gt;</span> publishes from the desk.
        </p>
      </div>
    </section>
  );
}