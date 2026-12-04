import { clientIp, fail, tooMany } from "@/server/auth";

// A bare username and password can no longer create an account: anyone could make as many accounts as they liked.
// New accounts are created by confirming an email code (/api/auth/email/start + verify) or a phone code, which keeps
// it to one account per person. Older apps that still call this get a clear message.
export async function POST(req: Request) {
  if (tooMany(`reg:${clientIp(req)}`, 10)) return fail("Too many attempts. Try again later.", 429);
  return fail("To keep one account per person, sign up with your email address. We send you a code to confirm it. If you already have an account, log in instead.", 400);
}
