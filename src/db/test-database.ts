import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { type AppDatabase, openDatabase } from "./database.ts";

/** Opens a new, fully migrated in-memory database for one test. */
export function createTestDatabase(): AppDatabase {
  const db = openDatabase(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
  return db;
}
