import { fail, getUser, json, readJson, tooMany } from "@/server/auth";
import { pool } from "@/server/db";
import { UUID } from "@/server/conv";

const REASONS = ["Spam", "Harassment", "Scam or fraud", "Inappropriate content", "Fake account", "Other"];

// Report a member to the admins.
export async function POST(req: Request) {
  const me = await getUser(req);
  if (!me) return fail("Not signed in.", 401);
  if (tooMany(`report:${me.id}`, 20)) return fail("Too many reports. Try again later.", 429);
  const b = await readJson(req);
  const target = String(b?.userId ?? "");
  const reason = String(b?.reason ?? "");
  if (!UUID.test(target) || target === me.id || !REASONS.includes(reason)) return fail("Pick a person and a reason.");
  if (!(await pool.query("SELECT 1 FROM users WHERE id = $1", [target])).rowCount) return fail("No such user.", 404);
  await pool.query("INSERT INTO reports (reporter_id, target_id, reason, details) VALUES ($1, $2, $3, $4)", [me.id, target, reason, String(b?.details ?? "").trim().slice(0, 500) || null]);
  return json({ ok: true }, 201);
}
