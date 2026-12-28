import { and, eq, getTableColumns, ne, sql } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import { documentLines, documents, products } from "../db/schema.ts";
import type { ProductFields } from "./fields.ts";
import { hasMovements } from "./movements.ts";
import { fromThousandths } from "./quantity.ts";

export interface Product extends ProductFields {
  id: number;
  stockLevel: number;
}

// The sorting of SQLite ignores letter case only for Latin letters.
const nameCollator = new Intl.Collator("uk", { sensitivity: "accent" });

/** Returns all products, sorted by name and then by SKU. */
export function listProducts(db: AppDatabase): Product[] {
  return (
    selectProducts(db)
      .orderBy(products.sku)
      .all()
      // This sort is stable, so equal names stay sorted by SKU.
      .sort((a, b) => nameCollator.compare(a.name, b.name))
      .map(toProduct)
  );
}

/** Returns undefined if the product does not exist. */
export function findProduct(db: AppDatabase, id: number): Product | undefined {
  const row = selectProducts(db).where(eq(products.id, id)).get();
  return row && toProduct(row);
}

/** Creates a product. Returns undefined if the SKU is already taken. */
export function createProduct(
  db: AppDatabase,
  fields: ProductFields,
): Product | undefined {
  const row = db
    .insert(products)
    .values(fields)
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  return row && { ...row, stockLevel: 0 };
}

/**
 * Changes only the given fields. At least one is required. The unit of a
 * product with movements cannot change.
 */
export function changeProduct(
  db: AppDatabase,
  id: number,
  changes: Partial<ProductFields>,
): Product | "not-found" | "sku-taken" | "has-movements" {
  return db.transaction(
    (tx) => {
      const row = selectProducts(tx).where(eq(products.id, id)).get();
      if (!row) {
        return "not-found";
      }
      const current = toProduct(row);
      const changed = { ...current, ...changes };
      if (changed.unit !== current.unit && hasMovements(tx, id)) {
        return "has-movements";
      }
      const other = tx
        .select()
        .from(products)
        .where(and(eq(products.sku, changed.sku), ne(products.id, id)))
        .get();
      if (other) {
        return "sku-taken";
      }
      tx.update(products).set(changes).where(eq(products.id, id)).run();
      return changed;
    },
    // Takes the write lock before the read, so that no other process can write between them.
    { behavior: "immediate" },
  );
}

/** Deletes a product. A product with movements cannot be deleted. */
export function deleteProduct(
  db: AppDatabase,
  id: number,
): "deleted" | "not-found" | "has-movements" {
  return db.transaction(
    (tx) => {
      if (hasMovements(tx, id)) {
        return "has-movements";
      }
      const { changes } = tx.delete(products).where(eq(products.id, id)).run();
      return changes > 0 ? "deleted" : "not-found";
    },
    // Takes the write lock before the read, so that no other process can write between them.
    { behavior: "immediate" },
  );
}

/**
 * Selects products with their stock levels in thousandths. Also works inside a
 * transaction.
 */
export function selectProducts(db: Pick<AppDatabase, "select">) {
  return (
    db
      .select({
        ...getTableColumns(products),
        thousandths: sql<number>`coalesce(sum(
          case ${documents.type}
            when 'receipt' then ${documentLines.quantity}
            else -${documentLines.quantity}
          end
        ), 0)`,
      })
      .from(products)
      // The left joins keep the products without movements.
      .leftJoin(documentLines, eq(documentLines.productId, products.id))
      .leftJoin(documents, eq(documents.id, documentLines.documentId))
      .groupBy(products.id)
      .$dynamic()
  );
}

function toProduct({
  thousandths,
  ...fields
}: ProductFields & { id: number; thousandths: number }): Product {
  return { ...fields, stockLevel: fromThousandths(thousandths) };
}
