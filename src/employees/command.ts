import { loadConfig } from "../config.ts";
import { type AppDatabase, openDatabase } from "../db/database.ts";

/**
 * Runs an npm command that takes a username as its only argument. Prints the
 * message that the action returns, or a readable error.
 */
export async function runEmployeeCommand(
  script: string,
  action: (db: AppDatabase, username: string) => string | Promise<string>,
): Promise<void> {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 1) {
      throw new Error(`Usage: npm run ${script} -- <username>`);
    }

    const db = openDatabase(loadConfig(process.env).databasePath);
    try {
      console.log(await action(db, args[0]));
    } finally {
      db.$client.close();
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
