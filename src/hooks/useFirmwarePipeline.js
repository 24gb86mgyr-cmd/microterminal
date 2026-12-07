import { useState } from "react";
import { publishRelease } from "@/lib/firmwareReleases";
import { exportTag } from "@/lib/firmwareExport";
import { SA_VERSION } from "@/lib/saConsole";

const IDLE_STAGES = { build: "idle", flash: "idle" };

// One button, two steps: build the package from the device record and settle on
// the newest compiled binary, then write that binary to the board. A .bin staged
// here is published first, so a fresh compile goes out without any form.
export default function useFirmwarePipeline({ generate, flasher }) {
  const [file, setFile] = useState(null);
  const [stages, setStages] = useState(IDLE_STAGES);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [published, setPublished] = useState(null);

  const releases = flasher.releases || [];
  const latest = releases.find((item) => item.channel === "stable") || releases[0] || null;

  function stage(key, value) {
    setStages((prev) => ({ ...prev, [key]: value }));
  }

  function chooseFile(picked) {
    setFile(picked || null);
    setError("");
    setPublished(null);
    setStages(IDLE_STAGES);
  }

  async function run() {
    if (running) return;
    setRunning(true);
    setError("");
    setPublished(null);
    setStages({ build: "run", flash: "idle" });

    try {
      // Build — the package is generated, and the binary is either the staged
      // one (published now) or the newest release already in the registry.
      generate();
      let target = latest;
      if (file) {
        target = await publishRelease({
          file,
          version: SA_VERSION,
          tag: exportTag(),
          channel: "stable",
          notes: "build and flash",
        });
        setPublished(target);
        flasher.reload();
      }
      if (!target) throw new Error("No compiled .bin yet — compile once with flash.sh from the package, then publish it.");
      if (target.id !== flasher.releaseId) flasher.selectRelease(target.id);
      flasher.chooseFile(null);
      stage("build", "done");

      // Flash — straight over USB serial.
      stage("flash", "run");
      const result = await flasher.flash(target);
      if (!result.ok) throw new Error(result.error || "The flash failed.");
      stage("flash", "done");
    } catch (err) {
      setError(err?.message || "The run stopped.");
      setStages((prev) => ({
        build: prev.build === "run" ? "error" : prev.build,
        flash: prev.flash === "run" ? "error" : prev.flash,
      }));
    } finally {
      setRunning(false);
    }
  }

  return { file, chooseFile, stages, error, running, published, latest, run };
}