import type { ErrorRequestHandler, Express, RequestHandler } from "express";

/** Call this after all routes: it answers what they did not handle. */
export function registerErrorHandlers(app: Express): void {
  app.use(notFoundHandler);
  app.use(errorHandler);
}

const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found" });
};

// Express recognizes an error handler by its four parameters.
const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  console.error("Unexpected error:", error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({ error: "Internal server error" });
};
