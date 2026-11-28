import { clientIp, fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { normalizePhone } from "@/server/phone";

// Contact discovery: send phone numbers from the address book, get back which ones are on Royal Chat.
// Only people who signed up with a phone number can be found, and only the matches are returned.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`contacts:${me.id}:${clientIp(req)}`, 30)) return fail("Too many lookups. Try again later.", 429);
  const body = await readJson(req);
  const raw = Array.isArray(body?.phones) ? (body.phones as unknown[]).slice(0, 1000) : [];
  const phones = [...new Set(raw.map(normalizePhone).filter((p): p is string => !!p))];
  if (phones.length === 0) return json({ matches: [] });

  const { rows } = await pool.query(
    "SELECT id, username, display_name, phone FROM users WHERE phone = ANY($1::text[]) AND id <> $2 LIMIT 500",
    [phones, me.id],
  );
  return json({ matches: rows.map((r) => ({ id: r.id, username: r.username, displayName: r.display_name, phone: r.phone })) });
}
