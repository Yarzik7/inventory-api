import express, {
  type ErrorRequestHandler,
  type Response,
  Router,
} from "express";
import type { AppDatabase } from "../db/database.ts";
import {
  InvalidProductError,
  parseNewProduct,
  parseProductChanges,
} from "./fields.ts";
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
    } else {
      res.json(result);
    }
  });

  router.delete("/products/:id", (req, res) => {
    const id = parseId(req.params.id);
    if (id === undefined || !deleteProduct(db, id)) {
      sendProductNotFound(res);
      return;
    }
    res.status(204).end();
  });

  router.use(invalidProductHandler);

  return router;
}

/** Returns undefined if the text is not a valid id. */
function parseId(text: string): number | undefined {
  const id = /^[1-9][0-9]*$/.test(text) ? Number(text) : undefined;
  return Number.isSafeInteger(id) ? id : undefined;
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
