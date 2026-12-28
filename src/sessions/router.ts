import express, { Router } from "express";
import type { AppDatabase } from "../db/database.ts";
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}
