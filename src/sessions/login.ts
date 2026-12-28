import { createHash, randomBytes } from "node:crypto";
import { eq, lte } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import { employees, sessions } from "../db/schema.ts";
import { PLACEHOLDER_HASH, verifyPassword } from "../employees/password.ts";
import { normalizeUsername } from "../employees/username.ts";

const SESSION_DURATION_MS = 18 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

export interface NewSession {
  token: string;
  expiresAt: Date;
}

/** Starts a session. Returns undefined if the credentials are wrong. */
export async function logIn(
  db: AppDatabase,
  username: string,
  password: string,
): Promise<NewSession | undefined> {
  const normalized = normalizeUsername(username);
  const employee =
    normalized === undefined
      ? undefined
      : db
          .select()
          .from(employees)
          .where(eq(employees.username, normalized))
          .get();
  // An unknown or invalid username must cost the same hashing work as a wrong password.
  const passwordMatches = await verifyPassword(
    password,
    employee?.passwordHash ?? PLACEHOLDER_HASH,
  );
  if (!employee || !passwordMatches) {
    return undefined;
  }

  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);
  db.transaction((tx) => {
    tx.delete(sessions).where(lte(sessions.expiresAt, now)).run();
    tx.insert(sessions)
      .values({
        tokenHash: hashToken(token),
        employeeId: employee.id,
        expiresAt,
      })
      .run();
  });
  return { token, expiresAt };
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
