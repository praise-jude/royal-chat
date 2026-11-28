import { Pool } from "pg";

// One pool per server process (survives hot reload in dev). DATABASE_URL comes from /opt/royal-chat/.env on the server.
const g = globalThis as unknown as { __royalPool?: Pool };

export const pool: Pool = (g.__royalPool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30_000,
}));
