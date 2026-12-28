import { STATUS_CODES } from "node:http";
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
const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (isPathError(error) && !res.headersSent) {
    notFoundHandler(req, res, next);
    return;
  }
  // Do not log it: the error contains the request body, which can hold a password.
  if (isBodyError(error) && !res.headersSent) {
    const message =
      error.type === "entity.parse.failed"
        ? "Invalid JSON"
        : STATUS_CODES[error.status];
    res.status(error.status).json({ error: message });
    return;
  }
  console.error("Unexpected error:", error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({ error: "Internal server error" });
};

/**
 * Recognizes the error of Express for a path parameter that cannot be decoded,
 * such as "%E0". No resource has such a path.
 */
function isPathError(error: unknown): boolean {
  return error instanceof URIError && "status" in error && error.status === 400;
}

/**
 * Recognizes the errors of express.json() that the client caused. The library
 * marks them with `expose`. Not all of them have a `type`.
 */
function isBodyError(
  error: unknown,
): error is { status: number; type?: string } {
  return (
    error instanceof Error &&
    "expose" in error &&
    error.expose === true &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}
