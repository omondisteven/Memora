// packages\db\drizzle.ts
import "dotenv/config";

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

import serverConfig from "@karakeep/shared/config";

import * as schema from "./schema";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use serverConfig.dataDir which is properly validated
export const dbPath = path.resolve(
  __dirname,
  "../..",
  serverConfig.dataDir,
  "db.db",
);

console.log("📂 Using database file:", dbPath);

// Ensure DB directory exists
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  console.log("📁 Creating database directory:", dbDir);
  fs.mkdirSync(dbDir, { recursive: true });
}

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDB() {
  if (_db) return _db;

  if (typeof window !== "undefined") {
    throw new Error("Drizzle database can only be accessed on the server");
  }

  const { default: Database } = await import("better-sqlite3");
  const sqlite = new Database(dbPath);

  // Apply PRAGMA settings
  if (serverConfig.database.walMode) {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("synchronous = NORMAL");
  } else {
    sqlite.pragma("journal_mode = DELETE");
  }
  sqlite.pragma("cache_size = -65536");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("temp_store = MEMORY");

  _db = drizzle(sqlite, { schema });
  return _db;
}

export type DB = ReturnType<typeof drizzle>;

// In-memory DB for testing
export async function getInMemoryDB(runMigrations: boolean) {
  const { default: Database } = await import("better-sqlite3");
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema, logger: false });

  if (runMigrations) {
    const migrationsFolder = path.resolve(__dirname, "./drizzle");
    await migrate(db, { migrationsFolder });
  }

  return db;
}

export const db = await getDB();
