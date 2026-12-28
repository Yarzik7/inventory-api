import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer("id").primaryKey(),
  /** Always in lower case. */
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  /** Null while the employee is active. */
  deactivatedAt: integer("deactivated_at", { mode: "timestamp_ms" }),
});

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the token. The token itself is never stored. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

/** The units of measure that a product can have. */
export const UNITS = ["pcs", "kg", "g", "l", "ml", "m"] as const;

export const products = sqliteTable("products", {
  /** The id of a deleted product is never used again. */
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  /** Always in upper case. */
  sku: text("sku").notNull().unique(),
  unit: text("unit", { enum: UNITS }).notNull(),
});

export const DOCUMENT_TYPES = ["receipt", "withdrawal"] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Receipts and withdrawals. They are never changed or deleted. */
export const documents = sqliteTable("documents", {
  /** The document number. Both types share one sequence. */
  id: integer("id").primaryKey(),
  type: text("type", { enum: DOCUMENT_TYPES }).notNull(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  note: text("note"),
});

/** Each line is a movement of one product. */
export const documentLines = sqliteTable(
  "document_lines",
  {
    /** Keeps the lines in the order in which they were sent. */
    id: integer("id").primaryKey(),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    /**
     * In thousandths of the unit, so that fractions add up exactly. Always
     * positive: the type of the document gives the direction.
     */
    quantity: integer("quantity").notNull(),
  },
  (table) => [
    uniqueIndex("document_lines_document_id_product_id_unique").on(
      table.documentId,
      table.productId,
    ),
    index("document_lines_product_id_document_id_index").on(
      table.productId,
      table.documentId,
    ),
  ],
);
