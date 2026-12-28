import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
