import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import { employees, sessions } from "../db/schema.ts";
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

/**
 * Replaces the password of an employee, ends all their sessions and returns the
 * generated password.
 */
export async function resetPassword(
  db: AppDatabase,
  username: string,
): Promise<string> {
  const password = generatePassword();
  const passwordHash = await hashPassword(password);
  changeAccess(db, username, { passwordHash });
  return password;
}

/** Takes away the access of an employee and ends all their sessions. */
export function deactivateEmployee(db: AppDatabase, username: string): void {
  changeAccess(db, username, { deactivatedAt: new Date() });
}

/** Changes an active employee and ends all their sessions in one transaction. */
function changeAccess(
  db: AppDatabase,
  username: string,
  change: { passwordHash: string } | { deactivatedAt: Date },
): void {
  const normalized = normalizeUsername(username);
  db.transaction(
    (tx) => {
      const employee =
        normalized === undefined
          ? undefined
          : tx
              .select()
              .from(employees)
              .where(eq(employees.username, normalized))
              .get();
      if (!employee) {
        throw new Error(`There is no employee with the username "${username}"`);
      }
      if (employee.deactivatedAt) {
        throw new Error(
          `The employee "${employee.username}" is already deactivated`,
        );
      }
      tx.update(employees)
        .set(change)
        .where(eq(employees.id, employee.id))
        .run();
      tx.delete(sessions).where(eq(sessions.employeeId, employee.id)).run();
    },
    // Takes the write lock before the read, so that no other process can write between them.
    { behavior: "immediate" },
  );
}
