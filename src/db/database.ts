import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

export type AppDatabase = ReturnType<typeof openDatabase>;

export function openDatabase(path: string) {
  // SQLite creates the database file, but not its folder.
  mkdirSync(dirname(path), { recursive: true });

  const client = new Database(path);
  client.pragma("foreign_keys = ON");
  client.pragma("journal_mode = WAL");
  return drizzle(client);
}
