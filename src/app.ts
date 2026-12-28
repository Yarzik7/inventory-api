import express, { type Express } from "express";
import type { AppDatabase } from "./db/database.ts";
import { createDocumentsRouter } from "./documents/router.ts";
import { registerErrorHandlers } from "./errors.ts";
import { createHealthRouter } from "./health/router.ts";
import { createProductsRouter } from "./products/router.ts";
import { requireSession } from "./sessions/authentication.ts";
import { createLoginRouter, createLogoutRouter } from "./sessions/router.ts";

export function createApp(db: AppDatabase): Express {
  const app = express();

  // Public: no token is needed.
  app.use(createHealthRouter(db));
  app.use(createLoginRouter(db));

  // Everything below this line requires a token. Add new endpoints there.
  app.use(requireSession(db));
  app.use(createLogoutRouter(db));
  app.use(createProductsRouter(db));
  app.use(createDocumentsRouter(db));

  registerErrorHandlers(app);

  return app;
}
