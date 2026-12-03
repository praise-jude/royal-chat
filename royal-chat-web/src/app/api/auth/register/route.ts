import { clientIp, createSession, fail, hashPassword, json, readJson, sessionCookie, tooMany } from "@/server/auth";
import { pool } from "@/server/db";

export async function POST(req: Request) {
  if (tooMany(`reg:${clientIp(req)}`, 10)) return fail("Too many attempts. Try again later.", 429);
  const body = await readJson(req);
  if (!body) return fail("Send JSON.");

  const username = String(body.username ?? "").trim().toLowerCase();
  const displayName = String(body.displayName ?? "").trim();
  const password = String(body.password ?? "");
  if (!/^[a-z0-9._]{3,30}$/.test(username)) return fail("Username: 3-30 letters, numbers, dots or underscores.");
  if (displayName.length < 1 || displayName.length > 60) return fail("Display name must be 1-60 characters.");
  if (password.length < 8 || password.length > 200) return fail("Password must be at least 8 characters.");

  try {
    const { rows } = await pool.query(
      "INSERT INTO users (username, display_name, password_hash) VALUES ($1, $2, $3) RETURNING id",
      [username, displayName, await hashPassword(password)],
    );
    const token = await createSession(rows[0].id, req.headers.get("user-agent"));
    return json({ token, user: { id: rows[0].id, username, displayName } }, 201, {
      "Set-Cookie": sessionCookie(token),
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return fail("That username is taken.", 409);
    throw e;
  }
}
