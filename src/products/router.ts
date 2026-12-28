import express, {
  type ErrorRequestHandler,
  type Response,
  Router,
} from "express";
import type { AppDatabase } from "../db/database.ts";
import { parseId } from "../ids.ts";
import {
  InvalidProductError,
  parseNewProduct,
  parseProductChanges,
} from "./fields.ts";
import { listMovements } from "./movements.ts";
import {
  changeProduct,
  createProduct,
  deleteProduct,
  findProduct,
  listProducts,
} from "./operations.ts";

/** Its endpoints need `requireSession` in front of them. */
export function createProductsRouter(db: AppDatabase): Router {
  const router = Router();

  router.post("/products", express.json(), (req, res) => {
    // There is no body if the request has no JSON content type.
    const fields = parseNewProduct(req.body ?? {});
    const product = createProduct(db, fields);
    if (!product) {
      sendSkuTaken(res, fields.sku);
      return;
    }
    res.status(201).json(product);
  });

  router.get("/products", (_req, res) => {
    res.json({ products: listProducts(db) });
  });

  router.get("/products/:id", (req, res) => {
    const id = parseId(req.params.id);
    const product = id === undefined ? undefined : findProduct(db, id);
    if (!product) {
      sendProductNotFound(res);
      return;
    }
    res.json(product);
  });

  router.patch("/products/:id", express.json(), (req, res) => {
    const id = parseId(req.params.id);
    if (id === undefined) {
      sendProductNotFound(res);
      return;
    }
    const changes = parseProductChanges(req.body ?? {});
    const result = changeProduct(db, id, changes);
    if (result === "not-found") {
      sendProductNotFound(res);
    } else if (result === "sku-taken") {
      sendSkuTaken(res, changes.sku);
    } else if (result === "has-movements") {
      res.status(409).json({
        error: "The unit of a product with movements cannot change",
      });
    } else {
      res.json(result);
    }
  });

  router.delete("/products/:id", (req, res) => {
    const id = parseId(req.params.id);
    const result = id === undefined ? "not-found" : deleteProduct(db, id);
    if (result === "not-found") {
      sendProductNotFound(res);
    } else if (result === "has-movements") {
      res
        .status(409)
        .json({ error: "A product with movements cannot be deleted" });
    } else {
      res.status(204).end();
    }
  });

  router.get("/products/:id/movements", (req, res) => {
    const id = parseId(req.params.id);
    if (id === undefined || !findProduct(db, id)) {
      sendProductNotFound(res);
      return;
    }
    const { before } = req.query;
    const beforeId = typeof before === "string" ? parseId(before) : undefined;
    if (before !== undefined && beforeId === undefined) {
      res.status(400).json({ error: '"before" must be a document number' });
      return;
    }
    res.json(listMovements(db, id, beforeId));
  });

  router.use(invalidProductHandler);

  return router;
}

function sendProductNotFound(res: Response): void {
  res.status(404).json({ error: "There is no product with this id" });
}

function sendSkuTaken(res: Response, sku: string | undefined): void {
  res.status(409).json({ error: `The SKU "${sku}" is already taken` });
}

// Express recognizes an error handler by its four parameters.
const invalidProductHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof InvalidProductError) {
    res.status(400).json({ error: error.message });
    return;
  }
  next(error);
};
