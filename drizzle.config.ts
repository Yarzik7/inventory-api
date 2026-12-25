import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";
import { loadConfig } from "./src/config.ts";

if (existsSync(".env")) {
  loadEnvFile(".env");
}

const { databasePath } = loadConfig(process.env);

// SQLite creates the database file, but not its folder.
mkdirSync(dirname(databasePath), { recursive: true });

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: databasePath },
});
