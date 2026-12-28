import express, { type ErrorRequestHandler, Router } from "express";
import type { AppDatabase } from "../db/database.ts";
import { parseId } from "../ids.ts";
import { InvalidDocumentError, parseNewDocument } from "./fields.ts";
import { findDocument, recordDocument } from "./operations.ts";

/** Its endpoints need `requireSession` in front of them. */
export function createDocumentsRouter(db: AppDatabase): Router {
  const router = Router();

  router.post("/receipts", express.json(), (req, res) => {
    // There is no body if the request has no JSON content type.
    const fields = parseNewDocument(req.body ?? {});
    const id = recordDocument(db, "receipt", res.locals.employeeId, fields);
    res.status(201).json(findDocument(db, "receipt", id));
  });

  router.get("/receipts/:id", (req, res) => {
    const id = parseId(req.params.id);
    const receipt =
      id === undefined ? undefined : findDocument(db, "receipt", id);
    if (!receipt) {
      res.status(404).json({ error: "There is no receipt with this id" });
      return;
    }
    res.json(receipt);
  });

  router.use(invalidDocumentHandler);

  return router;
}

// Express recognizes an error handler by its four parameters.
const invalidDocumentHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  next,
) => {
  if (error instanceof InvalidDocumentError) {
    res.status(400).json({ error: error.message });
    return;
  }
  next(error);
};
