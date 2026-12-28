import express, { type ErrorRequestHandler, Router } from "express";
import type { AppDatabase } from "../db/database.ts";
import { DOCUMENT_TYPES } from "../db/schema.ts";
import { parseId } from "../ids.ts";
import { InvalidDocumentError, parseNewDocument } from "./fields.ts";
import {
  findDocument,
  NotEnoughStockError,
  recordDocument,
} from "./operations.ts";

/** Its endpoints need `requireSession` in front of them. */
export function createDocumentsRouter(db: AppDatabase): Router {
  const router = Router();

  for (const type of DOCUMENT_TYPES) {
    router.post(`/${type}s`, express.json(), (req, res) => {
      // There is no body if the request has no JSON content type.
      const fields = parseNewDocument(req.body ?? {});
      const id = recordDocument(db, type, res.locals.employeeId, fields);
      res.status(201).json(findDocument(db, type, id));
    });

    router.get(`/${type}s/:id`, (req, res) => {
      const id = parseId(req.params.id);
      const document =
        id === undefined ? undefined : findDocument(db, type, id);
      if (!document) {
        res.status(404).json({ error: `There is no ${type} with this id` });
        return;
      }
      res.json(document);
    });
  }

  router.use(documentErrorHandler);

  return router;
}

// Express recognizes an error handler by its four parameters.
const documentErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof InvalidDocumentError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof NotEnoughStockError) {
    res.status(409).json({ error: error.message, shortages: error.shortages });
    return;
  }
  next(error);
};
