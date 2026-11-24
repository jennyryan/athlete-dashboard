import { neon } from "@neondatabase/serverless";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import * as schema from "./schema";

/**
 * With DATABASE_URL set (a Neon connection string) this talks to Neon.
 * Without it, it uses PGlite: a real Postgres stored in ./.pglite, so the app
 * runs locally with no account or setup.
 */
type Db = ReturnType<typeof drizzlePglite<typeof schema>>;

function createDb(): Db {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Both drivers expose the same query API; the cast keeps one type.
    return drizzleNeon(neon(url), { schema }) as unknown as Db;
  }
  return drizzlePglite(new PGlite("./.pglite"), { schema });
}

const globalForDb = globalThis as unknown as { db?: Db };

function getDb(): Db {
  // One instance per process, reused across hot reloads. PGlite allows only
  // one process to open ./.pglite at a time.
  globalForDb.db ??= createDb();
  return globalForDb.db;
}

/**
 * Opens the connection on first use rather than on import, so `next build`
 * (which imports this file in several workers) never touches the database.
 */
export const db = new Proxy({} as Db, {
  get(_, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export const usingLocalDb = !process.env.DATABASE_URL;
