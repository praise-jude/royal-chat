import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";
import { GATES } from "@/server/gates";

export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const rows = (await pool.query("SELECT key, min_followers, enabled FROM feature_gates")).rows;
  return json({
    features: GATES.map((g) => {
      const r = rows.find((x) => x.key === g.key);
      return { key: g.key, label: g.label, desc: g.desc, min: r?.min_followers ?? 0, enabled: r?.enabled ?? true };
    }),
  });
}

// Set the follower count at which a feature opens (0 = everyone) and whether it is on at all.
export async function PUT(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const g = GATES.find((x) => x.key === b?.key);
  if (!g) return fail("Unknown feature.");
  const min = Number(b?.min);
  if (!Number.isInteger(min) || min < 0 || min > 10_000_000) return fail("Followers must be a whole number from 0 up.");
  const enabled = b?.enabled !== false;
  await pool.query(
    "INSERT INTO feature_gates (key, min_followers, enabled) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET min_followers = $2, enabled = $3, updated_at = now()",
    [g.key, min, enabled],
  );
  await audit(admin.id, "feature-gate", null, `${g.key}: ${min} followers, ${enabled ? "on" : "off"}`);
  return json({ ok: true });
}
