// Safe handling of files admins upload for lives. Nothing is trusted from the upload itself (the name, the type the browser
// claims): the real type is read from the first bytes of the file, only plain pictures and audio are accepted, and files are
// stored under random names and served back with headers that stop a browser from running them as anything else.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";

export const MAX_BG = 2 * 1024 * 1024; // background picture
export const MAX_SOUND = 1024 * 1024; // sound effect
export const MAX_STICKER = 200 * 1024; // emoji image
export type Sniffed = { mime: string; family: "image" | "audio" };

const ascii = (b: Buffer, from: number, to: number) => b.subarray(from, to).toString("latin1");

/** Works out what a file really is. Returns null for anything that is not a plain picture or sound (SVG, HTML, scripts, programs, archives...). */
export function sniff(b: Buffer): Sniffed | null {
  if (b.length < 16) return null;
  if (b[0] === 0x89 && ascii(b, 1, 4) === "PNG") return { mime: "image/png", family: "image" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", family: "image" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { mime: "image/webp", family: "image" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WAVE") return { mime: "audio/wav", family: "audio" };
  if (ascii(b, 0, 4) === "OggS") return { mime: "audio/ogg", family: "audio" };
  if (ascii(b, 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { mime: "audio/mpeg", family: "audio" };
  if (ascii(b, 4, 8) === "ftyp") return { mime: "audio/mp4", family: "audio" };
  return null;
}

/** Looks for text that would be dangerous if a browser ever treated the file as a web page (extra safety on top of the type check). */
export function looksActive(b: Buffer): boolean {
  const head = b.subarray(0, Math.min(b.length, 4096)).toString("latin1").toLowerCase();
  return /<script|<html|<svg|javascript:|<iframe|<\?php|#!\/bin/.test(head);
}

const run = promisify(execFile);
const SCANNER = ["/usr/bin/clamdscan", "/usr/bin/clamscan"].find((p) => existsSync(p));
export const scannerInstalled = () => !!SCANNER;

// ClamAV needs about 40 seconds to wake up each time, so new uploads are scanned in the background, one at a time (a second one waits its turn).
let queue: Promise<unknown> = Promise.resolve();
/** Scans a file. Resolves "clean", "infected" or "error" (the scanner itself failed, so the file stays switched off). */
export function virusScan(path: string): Promise<"clean" | "infected" | "error"> {
  if (!SCANNER) return Promise.resolve("clean");
  const job = queue.then(async () => {
    try {
      await run(SCANNER, ["--no-summary", path], { timeout: 180_000 });
      return "clean" as const;
    } catch (e) {
      return (e as { code?: number }).code === 1 ? ("infected" as const) : ("error" as const);
    }
  });
  queue = job.catch(() => {});
  return job;
}

export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} _.'&()-]/gu, "").trim().slice(0, 60);
// A pack is a handful of plain emoji (no letters, no links), up to 12.
export function cleanEmojis(input: string): string[] | null {
  const list = input.match(/\p{Extended_Pictographic}\uFE0F?/gu) ?? [];
  const unique = [...new Set(list)].slice(0, 12);
  return unique.length ? unique : null;
}
