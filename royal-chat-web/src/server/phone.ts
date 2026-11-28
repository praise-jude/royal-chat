import { createHmac } from "node:crypto";

export const hashCode = (phone: string, code: string) =>
  createHmac("sha256", process.env.OTP_SECRET ?? "").update(`${phone}:${code}`).digest("hex");

// Accepts "+234 801 234 5678" style input; returns E.164 (+ and 8-15 digits) or null.
export const normalizePhone = (raw: unknown): string | null => {
  const p = String(raw ?? "").replace(/[\s().-]/g, "");
  return /^\+[1-9][0-9]{7,14}$/.test(p) ? p : null;
};
