import { sql } from "drizzle-orm";
import { Router } from "express";
import type { AppDatabase } from "../db/database.ts";

export function createHealthRouter(db: AppDatabase): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    try {
      db.get(sql`SELECT 1`);
    } catch (error) {
      console.error("Health check failed:", error);
      res.status(503).json({ status: "error" });
      return;
    }
    res.json({ status: "ok" });
  });

  return router;
}
