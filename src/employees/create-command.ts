import { loadConfig } from "../config.ts";
import { openDatabase } from "../db/database.ts";
import { createEmployee } from "./operations.ts";

async function run(args: string[]): Promise<void> {
  if (args.length !== 1) {
    throw new Error("Usage: npm run employee:create -- <username>");
  }

  const db = openDatabase(loadConfig(process.env).databasePath);
  try {
    const password = await createEmployee(db, args[0]);
    console.log(`Password (shown only once): ${password}`);
  } finally {
    db.$client.close();
  }
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
