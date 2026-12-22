import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

let cached: ReturnType<typeof drizzle> | null = null;
let cachedUrl: string | null = null;

export function getDb() {
  const url = process.env.TURSO_DATABASE_URL;

  if (!url) {
    throw new Error(
      "TURSO_DATABASE_URL is unset. Point it at the libSQL database (for example `file:local.db` during development) before using the database."
    );
  }

  if (cached && cachedUrl === url) return cached;
  cached = drizzle(createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN, timeout: 5_000 }));
  cachedUrl = url;
  return cached;
}
