import { createHmac } from "node:crypto";

export const hashCode = (phone: string, code: string) =>
  createHmac("sha256", process.env.OTP_SECRET ?? "").update(`${phone}:${code}`).digest("hex");

// Accepts "+234 801 234 5678" style input; returns E.164 (+ and 8-15 digits) or null.
export const normalizePhone = (raw: unknown): string | null => {
  let p = String(raw ?? "").replace(/[\s().-]/g, "");
  if (/^0[789][01][0-9]{8}$/.test(p)) p = "+234" + p.slice(1); // Nigerian local format, e.g. 0805 377 4667
  return /^\+[1-9][0-9]{7,14}$/.test(p) ? p : null;
};
