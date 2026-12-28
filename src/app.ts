import express, { type Express } from "express";
import type { AppDatabase } from "./db/database.ts";
import { registerErrorHandlers } from "./errors.ts";
import { createHealthRouter } from "./health/router.ts";
import { createLoginRouter } from "./sessions/router.ts";

export function createApp(db: AppDatabase): Express {
  const app = express();

  app.use(createHealthRouter(db));
  app.use(createLoginRouter(db));

  registerErrorHandlers(app);

  return app;
}
