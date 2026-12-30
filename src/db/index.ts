import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * The database is optional (see README), so nothing here may throw at import time —
 * a static `import "@/db"` from a script or a health check must stay harmless.
 */
const globalForDb = globalThis as typeof globalThis & {
  __blueKeepPool?: Pool;
  __blueKeepDb?: ReturnType<typeof drizzle>;
};

export function getPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set: games can only use in-memory storage");
  return (globalForDb.__blueKeepPool ??= new Pool({ connectionString: url }));
}

export function getDb() {
  return (globalForDb.__blueKeepDb ??= drizzle(getPool()));
}

/** closes the pool (tests, or a graceful shutdown) */
export async function closeDb() {
  const pool = globalForDb.__blueKeepPool;
  globalForDb.__blueKeepPool = undefined;
  globalForDb.__blueKeepDb = undefined;
  if (pool) await pool.end();
}
