/// <reference lib="webworker" />
// Speech-to-text that runs entirely in the browser (Whisper tiny). The model file is downloaded once and cached;
// the audio never leaves this device.
import { pipeline, env } from "@huggingface/transformers";

env.allowLocalModels = false;
let asr: Awaited<ReturnType<typeof pipeline>> | null = null;

self.onmessage = async (e: MessageEvent<{ audio: Float32Array; language?: string }>) => {
  try {
    if (!asr) {
      asr = await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
        dtype: "q8",
        progress_callback: (p: { status?: string; progress?: number }) => {
          if (p.status === "progress" && typeof p.progress === "number") self.postMessage({ type: "download", pct: Math.round(p.progress) });
        },
      });
    }
    self.postMessage({ type: "working" });
    const out = (await (asr as unknown as (a: Float32Array, o: Record<string, unknown>) => Promise<{ text: string }>)(e.data.audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      ...(e.data.language ? { language: e.data.language, task: "transcribe" } : {}),
    })) as { text: string };
    self.postMessage({ type: "done", text: (out.text ?? "").trim() });
  } catch (err) {
    self.postMessage({ type: "error", message: (err as Error).message || "Transcription failed." });
  }
};
