import type { AppDatabase } from "../db/database.ts";
import { employees } from "../db/schema.ts";
import { generatePassword, hashPassword } from "./password.ts";
import { normalizeUsername } from "./username.ts";

/** Creates an employee and returns the generated password. */
export async function createEmployee(
  db: AppDatabase,
  username: string,
): Promise<string> {
  const normalized = normalizeUsername(username);
  if (normalized === undefined) {
    throw new Error(
      'A username must have 3 to 32 characters: Latin letters, digits, ".", "_" and "-"',
    );
  }

  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  const { changes } = db
    .insert(employees)
    .values({ username: normalized, passwordHash, createdAt: new Date() })
    .onConflictDoNothing({ target: employees.username })
    .run();
  if (changes === 0) {
    throw new Error(`The username "${normalized}" is already taken`);
  }
  return password;
}
