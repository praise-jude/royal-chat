import { ApiError, uploadFile, type Attachment } from "@/lib/api";

const SMALL = 8 * 1024 * 1024;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** True when a failure looks like "no internet / server restarting" rather than a real answer from the server. */
export const isOffline = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || [502, 503, 504].includes(e.status);

/**
 * Upload a file. Small files go in one request. Big files (up to 200 MB) go in 4 MB pieces; if the connection drops
 * the upload picks up where the server stopped, even after the page is reloaded (same file chosen again).
 */
export async function uploadAny(convId: string, file: Blob, name: string, durationMs?: number, onProgress?: (pct: number) => void): Promise<Attachment> {
  if (file.size <= SMALL) return uploadFile(convId, file, name, durationMs);
  const keyId = `rc-up:${convId}:${name}:${file.size}:${(file as File).lastModified ?? 0}`;
  let uploadId = localStorage.getItem(keyId);
  let received = 0;
  const headJson = { "content-type": "application/json" };

  if (uploadId) {
    const r = await fetch(`/api/uploads/${uploadId}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) {
      const d = await r.json();
      received = d.received;
    } else if (r && r.status === 404) uploadId = null;
  }
  if (!uploadId) {
    const r = await fetch(`/api/conversations/${convId}/uploads`, { method: "POST", headers: headJson, body: JSON.stringify({ name, mime: file.type || "application/octet-stream", size: file.size, durationMs }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(d.error ?? "Upload failed.", r.status);
    uploadId = d.uploadId as string;
    localStorage.setItem(keyId, uploadId);
  }

  let failures = 0;
  while (received < file.size) {
    const end = Math.min(file.size, received + 4 * 1024 * 1024);
    try {
      const r = await fetch(`/api/uploads/${uploadId}?offset=${received}`, { method: "PUT", body: file.slice(received, end) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 409 && typeof d.received === "number") {
        received = d.received; // the server is ahead or behind us: continue from its position
        continue;
      }
      if (!r.ok) {
        if ([502, 503, 504].includes(r.status)) throw new Error("retry");
        localStorage.removeItem(keyId);
        throw new ApiError(d.error ?? "Upload failed.", r.status);
      }
      failures = 0;
      received = d.received;
      onProgress?.(Math.round((received / file.size) * 100));
      if (d.done) {
        localStorage.removeItem(keyId);
        return d.attachment as Attachment;
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (++failures > 8) throw new ApiError("Upload paused: no connection. Choose the same file again to continue where it stopped.", 0);
      await sleep(Math.min(8000, 800 * failures * failures));
    }
  }
  throw new ApiError("Upload failed.", 0);
}

// ---------- Offline outbox for text messages ----------
export type Queued = { clientId: string; convId: string; body: string; replyTo?: number; at: number };
const OUTBOX = "rc-outbox";

export const loadOutbox = (): Queued[] => {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]");
  } catch {
    return [];
  }
};
export const saveOutbox = (q: Queued[]) => localStorage.setItem(OUTBOX, JSON.stringify(q.slice(-100)));
export const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
