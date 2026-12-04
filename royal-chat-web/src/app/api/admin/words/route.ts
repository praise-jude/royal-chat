import { fail, getAdmin } from "@/server/auth";

// Replaced by the Safety Centre dictionary (/api/admin/safety/words). Kept so old screens get a clear answer.
const gone = async (req: Request) => ((await getAdmin(req)) ? fail("The word list moved to the Safety Centre.", 410) : fail("Admins only.", 403));
export const GET = gone;
export const POST = gone;
export const DELETE = gone;
