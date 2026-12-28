import { eq } from "drizzle-orm";
import express, { Router } from "express";
import type { AppDatabase } from "../db/database.ts";
import { sessions } from "../db/schema.ts";
import { logIn } from "./login.ts";

export function createLoginRouter(db: AppDatabase): Router {
  const router = Router();

  router.post("/login", express.json(), async (req, res) => {
    // There is no body if the request has no JSON content type.
    const { username, password } = req.body ?? {};
    if (!isNonEmptyString(username) || !isNonEmptyString(password)) {
      res.status(400).json({
        error:
          'The body must be JSON with the non-empty strings "username" and "password"',
      });
      return;
    }

    const session = await logIn(db, username, password);
    if (!session) {
      res
        .status(401)
        .set("WWW-Authenticate", "Bearer")
        .json({ error: "Invalid username or password" });
      return;
    }
    res.json(session);
  });

  return router;
}

/** Its endpoint needs `requireSession` in front of it. */
export function createLogoutRouter(db: AppDatabase): Router {
  const router = Router();

  router.post("/logout", (_req, res) => {
    db.delete(sessions)
      .where(eq(sessions.tokenHash, res.locals.tokenHash))
      .run();
    res.status(204).end();
  });

  return router;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}
