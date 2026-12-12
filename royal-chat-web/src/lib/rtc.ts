// Keeping WebRTC calls and lives going on shaky networks.

/**
 * Watches one connection and calls `repair` when it has stopped working (and again every few seconds until it works).
 * Returns a function that stops watching.
 */
export function watchLink(get: () => RTCPeerConnection | null | undefined, repair: () => void) {
  let pc: RTCPeerConnection | null = null;
  let badSince = 0;
  let lastTry = 0;
  let wasUp = false;
  const iv = setInterval(() => {
    const now = Date.now();
    const next = get() ?? null;
    if (next !== pc) {
      pc = next; // a new connection gets time to set itself up
      badSince = now;
    }
    if (!pc || pc.connectionState === "closed") return;
    if (pc.connectionState === "connected") {
      wasUp = true;
      badSince = 0;
      return;
    }
    badSince ||= now;
    // A short blip mends itself; a failed link never does; a first connection may be slow.
    const wait = pc.connectionState === "failed" ? 0 : wasUp ? 4000 : 15000;
    if (now - badSince >= wait && now - lastTry >= 10000) {
      lastTry = now;
      repair();
    }
  }, 1000);
  return () => clearInterval(iv);
}

/**
 * Keeps the outgoing picture inside what the network can carry: lowers it quickly when packets are lost or delayed, raises it
 * slowly when the line is clean. A smaller sharp picture moves smoothly; a big one freezes and skips.
 */
export function adaptVideo(get: () => RTCPeerConnection[], cap: (count: number) => number) {
  const rate = new WeakMap<RTCPeerConnection, number>();
  const iv = setInterval(async () => {
    const all = get().filter((p) => p.connectionState === "connected");
    for (const pc of all) {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (!sender) continue;
      let lost = 0;
      let rtt = 0;
      (await pc.getStats().catch(() => null))?.forEach((r) => {
        if (r.type === "remote-inbound-rtp" && r.kind === "video") {
          lost = r.fractionLost ?? 0;
          rtt = r.roundTripTime ?? 0;
        }
      });
      const max = cap(all.length);
      const now = rate.get(pc) ?? max * 0.7;
      const next = Math.round(Math.max(150_000, Math.min(max, lost > 0.06 || rtt > 0.5 ? now * 0.7 : lost < 0.02 ? now * 1.15 : now)));
      rate.set(pc, next);
      const p = sender.getParameters() as RTCRtpSendParameters & { degradationPreference?: string };
      if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = next;
      p.degradationPreference = "maintain-framerate";
      sender.setParameters(p).catch(() => {});
    }
  }, 3000);
  return () => clearInterval(iv);
}

/** Holds a fraction of a second of sound and picture before playing, so uneven arrival doesn't show as skipping. */
export function cushion(pc: RTCPeerConnection, ms = 200) {
  for (const r of pc.getReceivers()) {
    try {
      (r as unknown as { jitterBufferTarget: number }).jitterBufferTarget = ms;
    } catch {
      /* this browser doesn't offer it */
    }
  }
}
