import { and, desc, eq, lt } from "drizzle-orm";
import type { AppDatabase } from "../db/database.ts";
import {
  type DocumentType,
  documentLines,
  documents,
  employees,
} from "../db/schema.ts";
import { fromThousandths } from "./quantity.ts";

const PAGE_SIZE = 50;

export interface Movement {
  documentId: number;
  type: DocumentType;
  quantity: number;
  recordedAt: Date;
  /** The username. */
  employee: string;
  note: string | null;
}

export interface MovementPage {
  movements: Movement[];
  /** The `before` of the next page, or null on the last page. */
  nextBefore: number | null;
}

/**
 * Returns one page of the history of a product, from the highest document
 * number to the lowest. With `before`, it has only lower numbers than that.
 */
export function listMovements(
  db: AppDatabase,
  productId: number,
  before?: number,
): MovementPage {
  const rows = db
    .select({
      documentId: documents.id,
      type: documents.type,
      quantity: documentLines.quantity,
      recordedAt: documents.recordedAt,
      employee: employees.username,
      note: documents.note,
    })
    .from(documentLines)
    .innerJoin(documents, eq(documents.id, documentLines.documentId))
    .innerJoin(employees, eq(employees.id, documents.employeeId))
    .where(
      and(
        eq(documentLines.productId, productId),
        before === undefined ? undefined : lt(documentLines.documentId, before),
      ),
    )
    .orderBy(desc(documentLines.documentId))
    // One more than a page shows whether there is a next page.
    .limit(PAGE_SIZE + 1)
    .all();
  const movements = rows
    .slice(0, PAGE_SIZE)
    .map((row) => ({ ...row, quantity: fromThousandths(row.quantity) }));
  return {
    movements,
    nextBefore:
      rows.length > PAGE_SIZE ? (movements.at(-1)?.documentId ?? null) : null,
  };
}

/** Also works inside a transaction. */
export function hasMovements(
  db: Pick<AppDatabase, "select">,
  productId: number,
): boolean {
  const line = db
    .select({ id: documentLines.id })
    .from(documentLines)
    .where(eq(documentLines.productId, productId))
    .limit(1)
    .get();
  return line !== undefined;
}
