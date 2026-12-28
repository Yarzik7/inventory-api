import { and, eq, ne } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import { products } from "../db/schema.ts";
import type { ProductFields } from "./fields.ts";

export interface Product extends ProductFields {
  id: number;
  stockLevel: number;
}

// The sorting of SQLite ignores letter case only for Latin letters.
const nameCollator = new Intl.Collator("uk", { sensitivity: "accent" });

/** Returns all products, sorted by name and then by SKU. */
export function listProducts(db: AppDatabase): Product[] {
  return (
    db
      .select()
      .from(products)
      .orderBy(products.sku)
      .all()
      // This sort is stable, so equal names stay sorted by SKU.
      .sort((a, b) => nameCollator.compare(a.name, b.name))
      .map(withStockLevel)
  );
}

/** Returns undefined if the product does not exist. */
export function findProduct(db: AppDatabase, id: number): Product | undefined {
  const row = db.select().from(products).where(eq(products.id, id)).get();
  return row && withStockLevel(row);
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
  return row && withStockLevel(row);
}

/** Changes only the given fields. At least one is required. */
export function changeProduct(
  db: AppDatabase,
  id: number,
  changes: Partial<ProductFields>,
): Product | "not-found" | "sku-taken" {
  return db.transaction(
    (tx) => {
      const current = tx
        .select()
        .from(products)
        .where(eq(products.id, id))
        .get();
      if (!current) {
        return "not-found";
      }
      const changed = { ...current, ...changes };
      const other = tx
        .select()
        .from(products)
        .where(and(eq(products.sku, changed.sku), ne(products.id, id)))
        .get();
      if (other) {
        return "sku-taken";
      }
      tx.update(products).set(changes).where(eq(products.id, id)).run();
      return withStockLevel(changed);
    },
    // Takes the write lock before the read, so that no other process can write between them.
    { behavior: "immediate" },
  );
}

/** Returns false if the product does not exist. */
export function deleteProduct(db: AppDatabase, id: number): boolean {
  return db.delete(products).where(eq(products.id, id)).run().changes > 0;
}

/** Nothing can change stock yet, so every stock level is 0. */
function withStockLevel(row: typeof products.$inferSelect): Product {
  return { ...row, stockLevel: 0 };
}
