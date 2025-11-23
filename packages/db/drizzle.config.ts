// packages/db/drizzle.config.ts
import "dotenv/config";

import path from "path";
import type { Config } from "drizzle-kit";

// Safe database path resolution without relying on serverConfig
const rootDir = path.resolve(__dirname, "../..");
const dataDir = process.env.DATA_DIR || "packages/db";
const databaseURL = path.resolve(rootDir, dataDir, "db.db");

console.log("📂 [drizzle.config.ts] Final absolute DB path:", databaseURL);

export default {
  dialect: "sqlite",
  schema: "./schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: databaseURL,
  },
} satisfies Config;
