import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import path from "node:path";

// The Android app file. Public on purpose (anyone can download it), served from a folder outside the app so a
// new website version never removes it. Supports resuming (Range) so a dropped connection doesn't restart a 70 MB download.
const FILE = path.join(process.env.DOWNLOADS_DIR ?? "/var/lib/royal-chat-downloads", "royal-chat.apk");

export async function GET(req: Request) {
  const size = await stat(FILE).then((s) => s.size).catch(() => -1);
  if (size < 0) return new Response("The Android app isn't published yet.", { status: 404 });
  const headers: Record<string, string> = {
    "content-type": "application/vnd.android.package-archive",
    "content-disposition": 'attachment; filename="RoyalChat.apk"',
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=300",
    "access-control-allow-origin": "*", // other websites may link to it
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(Readable.toWeb(createReadStream(FILE, { start, end })) as ReadableStream, {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(createReadStream(FILE)) as ReadableStream, { headers: { ...headers, "content-length": String(size) } });
}
