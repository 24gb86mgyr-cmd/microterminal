import React from "react";
import { RefreshCw } from "lucide-react";
import { fmtTime } from "@/lib/format";
import { LAB_VERSION, bridgeStats, resetReasonName } from "@/lib/lab";
import { NIGHT_HERON } from "@/lib/nightHeron";

const TONES = {
  up: "border-up/40 text-up",
  down: "border-down/40 text-down",
  muted: "border-border text-muted-foreground",
};

const DOTS = {
  up: "bg-up",
  down: "bg-down",
  muted: "bg-muted-foreground/60",
};

function Row({ title, status, tone, detail }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5">
      <div className="min-w-0">
        <div className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground">{title}</div>
        <div className="mt-0.5 num text-[11px] leading-relaxed text-foreground">{detail}</div>
      </div>
      <span
        className={`flex shrink-0 items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${
          TONES[tone] || TONES.muted
        }`}
      >
        <span className={`h-1.5 w-1.5 ${DOTS[tone] || DOTS.muted}`} />
        {status}
      </span>
    </div>
  );
}

export default function InstrumentRack({ device, serialConnected, samples, checking, onCheck }) {
  const stats = bridgeStats(samples || []);
  const wexp = device?.telemetry?.wexp;
  const wexpData = (wexp && wexp.data) || {};
  const firmware =
    device?.telemetry?.health?.data?.build ||
    wexpData.firmware ||
    device?.telemetry?.network?.data?.firmware ||
    NIGHT_HERON.build;

  const bridgeHealth =
    stats.median === null
      ? "Not loaded — no recorded samples yet."
      : `${stats.verified}/${stats.total} verified · ${Math.round(stats.median)} ms median · p95 ${
          stats.p95 === null ? "—" : `${Math.round(stats.p95)} ms`
        } · application-level RTT, not exchange latency.`;

  const healthReading = device?.telemetry?.health;
  const healthData = (healthReading && healthReading.data) || {};
  const resetName = healthReading ? resetReasonName(healthData.reset) : "NO READING";
  const resetTone = !healthReading ? "muted" : healthData.reset === 9 ? "down" : "up";
  const healthDetail = healthReading
    ? [
        `heap ${typeof healthData.heap_free === "number" ? `${Math.round(healthData.heap_free / 1024)} KiB free` : "—"}`,
        `NFC hold ${healthData.nfc_safety_hold ? "ON" : "OFF"}`,
        `armed ${healthData.nfc_armed ? "YES" : "NO"}`,
        `C5 ${healthData.c5 || "—"}`,
      ].join(" · ") + ` · read ${fmtTime(healthReading.at)}`
    : "No HEALTH reading stored. Run HEALTH over USB, or POST a health reading to deviceTelemetry.";

  const c5Detail = wexp
    ? `${wexpData.target || "target not reported"}${typeof wexpData.free_heap === "number" ? ` · ${wexpData.free_heap} B free` : ""}${
        typeof wexpData.rssi === "number" ? ` · ${wexpData.rssi} dBm` : ""
      } · last sample ${fmtTime(wexp.at)}`
    : "No C5 reading stored. WEXP commands relay over the S3 USB session.";

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs mr-auto">Instrument rack</h2>
        <span className="num text-[10px] text-muted-foreground">DEVELOPMENT ENVIRONMENT / {LAB_VERSION}</span>
        <button
          type="button"
          onClick={onCheck}
          disabled={checking || !device?.device_key}
          className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${checking ? "animate-spin" : ""}`} />
          {checking ? "MEASURING" : "RUN CHECK"}
        </button>
      </div>

      <div className="divide-y divide-border/70">
        <Row
          title="NH / CHRONOS — recorded bridge health"
          status={stats.median === null ? "NOT LOADED" : `${stats.verified} CHECKS`}
          tone={stats.median === null ? "muted" : "up"}
          detail={bridgeHealth}
        />
        <Row
          title="S3 control plane"
          status={serialConnected ? "USB VERIFIED" : "USB DISCONNECTED"}
          tone={serialConnected ? "up" : "muted"}
          detail={
            serialConnected
              ? "Port open · S3 replies stream into the command terminal."
              : "No port open. Connect Cardputer USB to read live firmware output."
          }
        />
        <Row
          title="C5 coprocessor"
          status={wexp ? wexpData.status || "READING STORED" : "NO READING"}
          tone={wexp ? "up" : "muted"}
          detail={c5Detail}
        />
        <Row
          title="S3 health — reset / heap / guard"
          status={resetName}
          tone={resetTone}
          detail={healthDetail}
        />
        <Row
          title="Firmware baseline"
          status={firmware}
          tone={serialConnected ? "up" : "muted"}
          detail={
            serialConnected
              ? "USB identity verified · run USB CHECK for the full system sweep."
              : "Runbook value until the board answers over USB."
          }
        />
      </div>
    </section>
  );
}