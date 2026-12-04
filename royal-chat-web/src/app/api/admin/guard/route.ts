import { audit, fail, getAdmin, json, readJson } from "@/server/auth";
import { pool } from "@/server/db";

// Royal Guard report: how much it screened, what it found, what it has learned, and its settings.
export async function GET(req: Request) {
  if (!(await getAdmin(req))) return fail("Admins only.", 403);
  const [daily, cats, sev, learned, settings] = await Promise.all([
    pool.query("SELECT day, scanned, flagged FROM guard_daily ORDER BY day DESC LIMIT 7"),
    pool.query("SELECT COALESCE(category, 'profanity') AS category, count(*)::int AS n FROM flags WHERE created_at > now() - interval '7 days' GROUP BY 1 ORDER BY n DESC"),
    pool.query("SELECT severity, count(*)::int AS n FROM flags WHERE status = 'open' GROUP BY severity"),
    pool.query("SELECT term, confirmed, dismissed FROM guard_term_stats WHERE dismissed >= 5 AND dismissed >= 3 * (confirmed + 1) ORDER BY dismissed DESC LIMIT 20"),
    pool.query("SELECT value FROM platform_settings WHERE key = 'guard'"),
  ]);
  const s = settings.rows[0]?.value ?? {};
  return json({
    daily: daily.rows.map((r) => ({ day: r.day, scanned: r.scanned, flagged: r.flagged })),
    categories: cats.rows,
    openBySeverity: Object.fromEntries(sev.rows.map((r) => [r.severity, r.n])),
    learnedQuiet: learned.rows,
    settings: { autoSuspend: s.autoSuspend === true, threshold: Number(s.threshold) || 3 },
  });
}

export async function PUT(req: Request) {
  const admin = await getAdmin(req);
  if (!admin) return fail("Admins only.", 403);
  const b = await readJson(req);
  const threshold = Math.min(20, Math.max(1, Math.floor(Number(b?.threshold)) || 3));
  const autoSuspend = b?.autoSuspend === true;
  await pool.query("INSERT INTO platform_settings (key, value) VALUES ('guard', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = now()", [JSON.stringify({ autoSuspend, threshold })]);
  await audit(admin.id, "guard-settings", null, `auto-suspend ${autoSuspend ? `on after ${threshold} serious flags` : "off"}`);
  return json({ ok: true });
}
