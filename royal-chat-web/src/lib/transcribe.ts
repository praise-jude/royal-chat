let worker: Worker | null = null;

/** Decode an audio file to 16 kHz mono samples, which is what the speech model wants. */
async function toSamples(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  const ctx = new AudioContext();
  const decoded = await ctx.decodeAudioData(buf);
  await ctx.close();
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

/** Turn a voice note into text on this device. onStatus reports the one-time model download and the work. */
export async function transcribe(blob: Blob, onStatus: (s: string) => void, language?: string): Promise<string> {
  onStatus("Preparing audio…");
  const audio = await toSamples(blob);
  worker ??= new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<{ type: string; pct?: number; text?: string; message?: string }>) => {
      if (e.data.type === "download") onStatus(`Downloading the speech model (one time)… ${e.data.pct}%`);
      else if (e.data.type === "working") onStatus("Listening…");
      else if (e.data.type === "done") resolve(e.data.text ?? "");
      else if (e.data.type === "error") reject(new Error(e.data.message));
    };
    w.onerror = () => reject(new Error("Speech-to-text isn't available in this browser."));
    w.postMessage({ audio, language }, [audio.buffer]);
  });
}
