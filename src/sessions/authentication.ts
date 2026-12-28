import { and, eq, gt } from "drizzle-orm";
import type { RequestHandler } from "express";
import type { AppDatabase } from "../db/database.ts";
import { sessions } from "../db/schema.ts";
import { hashToken } from "./token.ts";

/**
 * Lets a request through only if it has the token of an active session. The
 * next handlers find the hash of that token in `res.locals.tokenHash` and the id
 * of the employee in `res.locals.employeeId`.
 */
export function requireSession(db: AppDatabase): RequestHandler {
  return (req, res, next) => {
    const token = parseBearerToken(req.headers.authorization);
    const session =
      token === undefined
        ? undefined
        : db
            .select()
            .from(sessions)
            .where(
              and(
                eq(sessions.tokenHash, hashToken(token)),
                gt(sessions.expiresAt, new Date()),
              ),
            )
            .get();
    if (!session) {
      res
        .status(401)
        .set("WWW-Authenticate", "Bearer")
        .json({ error: "A valid token is required" });
      return;
    }
    res.locals.tokenHash = session.tokenHash;
    res.locals.employeeId = session.employeeId;
    next();
  };
}

/** The name of the scheme is case-insensitive (RFC 9110). */
function parseBearerToken(header: string | undefined): string | undefined {
  return header?.match(/^Bearer +(\S+)$/i)?.[1];
}
