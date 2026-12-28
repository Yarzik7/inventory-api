import { and, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import {
  type DocumentType,
  documentLines,
  documents,
  employees,
  products,
} from "../db/schema.ts";
import type { Unit } from "../products/fields.ts";
import {
  allowsFractions,
  fromThousandths,
  MAX_QUANTITY,
  toThousandths,
} from "../products/quantity.ts";
import { InvalidDocumentError, type NewDocument } from "./fields.ts";

export interface StockDocument {
  id: number;
  recordedAt: Date;
  /** The username. */
  employee: string;
  note: string | null;
  lines: {
    productId: number;
    sku: string;
    name: string;
    unit: Unit;
    quantity: number;
  }[];
}

/**
 * Records a document completely or not at all, and returns its number. Throws
 * an `InvalidDocumentError` for an unknown product or a wrong quantity.
 */
export function recordDocument(
  db: AppDatabase,
  type: DocumentType,
  employeeId: number,
  { note, lines }: NewDocument,
): number {
  return db.transaction(
    (tx) => {
      const productIds = lines.map((line) => line.productId);
      const units = new Map(
        tx
          .select({ id: products.id, unit: products.unit })
          .from(products)
          .where(inArray(products.id, productIds))
          .all()
          .map(({ id, unit }) => [id, unit]),
      );
      const movements = lines.map(({ productId, quantity }) => {
        const unit = units.get(productId);
        if (unit === undefined) {
          throw new InvalidDocumentError(
            `There is no product with the id ${productId}`,
          );
        }
        return {
          productId,
          quantity: parseQuantity(productId, quantity, unit),
        };
      });

      const { id } = tx
        .insert(documents)
        .values({ type, employeeId, recordedAt: new Date(), note })
        .returning({ id: documents.id })
        .get();
      tx.insert(documentLines)
        .values(movements.map((movement) => ({ documentId: id, ...movement })))
        .run();
      return id;
    },
    // Takes the write lock before the read, so that no other process can write between them.
    { behavior: "immediate" },
  );
}

/** Returns the quantity in thousandths. */
function parseQuantity(productId: number, value: unknown, unit: Unit): number {
  const quantity = toThousandths(value, unit);
  if (quantity === undefined) {
    const kind = allowsFractions(unit)
      ? "a number with at most 3 decimal places"
      : "a whole number";
    throw new InvalidDocumentError(
      `The "quantity" of the product ${productId} must be ${kind}, greater than 0 and at most ${MAX_QUANTITY}`,
    );
  }
  return quantity;
}

/** Returns undefined if there is no document of this type with this number. */
export function findDocument(
  db: AppDatabase,
  type: DocumentType,
  id: number,
): StockDocument | undefined {
  const document = db
    .select({
      id: documents.id,
      recordedAt: documents.recordedAt,
      employee: employees.username,
      note: documents.note,
    })
    .from(documents)
    .innerJoin(employees, eq(employees.id, documents.employeeId))
    .where(and(eq(documents.id, id), eq(documents.type, type)))
    .get();
  if (!document) {
    return undefined;
  }
  const lines = db
    .select({
      productId: products.id,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      quantity: documentLines.quantity,
    })
    .from(documentLines)
    .innerJoin(products, eq(products.id, documentLines.productId))
    .where(eq(documentLines.documentId, id))
    .orderBy(documentLines.id)
    .all();
  return {
    ...document,
    lines: lines.map((line) => ({
      ...line,
      quantity: fromThousandths(line.quantity),
    })),
  };
}
