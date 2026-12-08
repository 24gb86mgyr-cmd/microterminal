import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PcapWriter, parsePcapLine } from "@/lib/pcapBuilder";

// Passive Wi-Fi packet capture, assembled into a real .pcap the person can
// open in Wireshark. This only decodes frames the board already received over
// the air — it never transmits, deauths, or joins a network, and it shares the
// single USB-serial connection the shell already holds rather than opening a
// second one. SNIFF puts the board's own Wi-Fi radio in monitor mode, which
// drops any station association until the capture is stopped.
export default function useWifiSniff(serial) {
  const [packetCount, setPacketCount] = useState(0);
  const [byteLength, setByteLength] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");

  const writerRef = useRef(null);
  const getWriter = useCallback(() => {
    if (!writerRef.current) writerRef.current = new PcapWriter();
    return writerRef.current;
  }, []);

  const cursorRef = useRef(0);

  // Reads the same line log the shell console reads, picking out only the
  // "#PCAP ..." lines useSaShell already leaves unlogged. Independent of
  // whatever mode the shell happens to be in.
  useEffect(() => {
    const lines = serial?.lines || [];
    if (lines.length < cursorRef.current) cursorRef.current = 0; // the port reconnected
    if (lines.length <= cursorRef.current) return;
    const fresh = lines.slice(cursorRef.current);
    cursorRef.current = lines.length;

    const writer = getWriter();
    let added = 0;
    let malformed = 0;
    fresh.forEach((line) => {
      if (!parsePcapLine(line)) return; // not a capture line — the shell owns it
      if (writer.addLine(line)) added += 1;
      else malformed += 1;
    });
    if (added) {
      setPacketCount(writer.packetCount);
      setByteLength(writer.byteLength);
    }
    if (malformed) setError(`${malformed} malformed capture line(s) dropped.`);
  }, [serial?.lines, getWriter]);

  const start = useCallback(
    async (channelArg, run) => {
      if (!serial?.connected) {
        setError("Connect over USB first — capture needs the direct serial link, not the C5 relay.");
        return false;
      }
      setError("");
      const arg = String(channelArg || "").trim();
      const ok = await run(`SNIFF START${arg ? ` ${arg}` : ""}`);
      if (ok !== false) setCapturing(true);
      return ok;
    },
    [serial?.connected]
  );

  const stop = useCallback(
    async (run) => {
      await run("SNIFF STOP");
      setCapturing(false);
    },
    []
  );

  const clear = useCallback(() => {
    getWriter().reset();
    setPacketCount(0);
    setByteLength(0);
    setError("");
  }, [getWriter]);

  const downloadUrl = useMemo(() => null, []); // created on demand — see download()

  const download = useCallback(() => {
    const writer = getWriter();
    if (!writer.packetCount) return;
    const blob = writer.toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nightheron-capture-${new Date().toISOString().replace(/[:.]/g, "-")}.pcap`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [getWriter]);

  return { packetCount, byteLength, capturing, error, start, stop, clear, download, downloadUrl };
}
