import { pool } from "./db";

// One account per person: an email counts as the same address even when written with dots or a "+tag"
// (name+1@gmail.com, n.a.m.e@gmail.com and name@gmail.com are all one mailbox).
export function emailKey(email: string): string {
  const [local0, domain0] = email.toLowerCase().split("@");
  const domain = domain0 === "googlemail.com" ? "gmail.com" : domain0;
  let local = local0.split("+")[0];
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

/** True when another account already uses this mailbox (pass your own id to ignore your own account). */
export async function emailInUse(email: string, exceptUserId: string | null = null): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM users WHERE email IS NOT NULL AND id IS DISTINCT FROM $2::uuid AND (
       CASE WHEN split_part(lower(email), '@', 2) IN ('gmail.com', 'googlemail.com')
            THEN replace(split_part(split_part(lower(email), '@', 1), '+', 1), '.', '') || '@gmail.com'
            ELSE split_part(split_part(lower(email), '@', 1), '+', 1) || '@' || split_part(lower(email), '@', 2) END
     ) = $1 LIMIT 1`,
    [emailKey(email), exceptUserId],
  );
  return !!r.rowCount;
}
