import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const DIR = process.env.DOWNLOADS_DIR ?? "/var/lib/royal-chat-downloads";

// What the download page shows: whether the app is published, its size, version, date and checksum.
export async function GET() {
  const s = await stat(path.join(DIR, "royal-chat.apk")).catch(() => null);
  if (!s) return Response.json({ available: false });
  const meta = JSON.parse(await readFile(path.join(DIR, "royal-chat.json"), "utf8").catch(() => "{}")) as { version?: string; builtAt?: string; sha256?: string };
  return Response.json(
    { available: true, size: s.size, version: meta.version ?? "latest", updatedAt: meta.builtAt ?? s.mtime.toISOString(), sha256: meta.sha256 ?? null },
    { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } },
  );
}
