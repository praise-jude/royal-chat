import { fail, getUser, json } from "@/server/auth";

export async function GET(req: Request) {
  const user = await getUser(req);
  return user ? json({ user }) : fail("Not signed in.", 401);
}
