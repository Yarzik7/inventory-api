import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { openDatabase } from "./database.ts";

test("creates the missing folder and enables foreign keys and WAL", () => {
  const root = mkdtempSync(join(tmpdir(), "inventory-api-"));
  onTestFinished(() => rmSync(root, { recursive: true }));

  const { $client: client } = openDatabase(join(root, "data", "test.db"));
  try {
    expect(client.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(client.pragma("journal_mode", { simple: true })).toBe("wal");
  } finally {
    client.close();
  }
});
