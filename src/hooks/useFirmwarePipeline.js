import { useState } from "react";
import { publishRelease } from "@/lib/firmwareReleases";
import { exportTag } from "@/lib/firmwareExport";
import { SA_VERSION } from "@/lib/saConsole";

const IDLE_STAGES = { build: "idle", publish: "idle", flash: "idle" };

// One click runs the three steps in order: generate the package from the device
// record, publish the staged .bin as a tagged stable release, then write that
// release to the board. Nothing is typed, nothing is picked twice.
export default function useFirmwarePipeline({ generate, flasher }) {
  const [file, setFile] = useState(null);
  const [stages, setStages] = useState(IDLE_STAGES);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [published, setPublished] = useState(null);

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
    setStages({ build: "run", publish: "idle", flash: "idle" });

    try {
      // 1 — the package is built from the device record: no inputs to fill in.
      generate();
      stage("build", "done");

      // 2 — a staged .bin becomes a tagged stable release; otherwise the build
      // already selected in the registry is the one that gets written.
      stage("publish", "run");
      let target = flasher.release;
      if (file) {
        target = await publishRelease({
          file,
          version: SA_VERSION,
          tag: exportTag(),
          channel: "stable",
          notes: "one-click run",
        });
        setPublished(target);
        flasher.selectRelease(target.id);
        flasher.chooseFile(null);
        flasher.reload();
        stage("publish", "done");
      } else if (target) {
        stage("publish", "skip");
      } else {
        throw new Error("No binary yet — stage the compiled .bin here once, then run again.");
      }

      // 3 — write it over USB.
      stage("flash", "run");
      const result = await flasher.flash(target);
      if (!result.ok) throw new Error(result.error || "The flash failed.");
      stage("flash", "done");
    } catch (err) {
      setError(err?.message || "The run stopped.");
      setStages((prev) => ({
        ...prev,
        build: prev.build === "run" ? "error" : prev.build,
        publish: prev.publish === "run" ? "error" : prev.publish,
        flash: prev.flash === "run" ? "error" : prev.flash,
      }));
    } finally {
      setRunning(false);
    }
  }

  return { file, chooseFile, stages, error, running, published, run };
}