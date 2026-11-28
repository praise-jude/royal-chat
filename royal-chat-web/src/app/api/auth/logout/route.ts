import { endSession, json, sessionCookie } from "@/server/auth";

export async function POST(req: Request) {
  await endSession(req);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", true) });
}
