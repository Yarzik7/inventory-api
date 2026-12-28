import { UNITS } from "../db/schema.ts";

export type Unit = (typeof UNITS)[number];

export interface ProductFields {
  name: string;
  sku: string;
  unit: Unit;
}

const MAX_NAME_LENGTH = 200;

/** The data that a client sent for a product breaks the rules. */
export class InvalidProductError extends Error {}

/** Returns the fields of a new product in the form in which they are stored. */
export function parseNewProduct(body: Record<string, unknown>): ProductFields {
  return {
    name: parseName(body.name),
    sku: parseSku(body.sku),
    unit: parseUnit(body.unit),
  };
}

/**
 * Returns only the fields that were sent, in the form in which they are stored.
 */
export function parseProductChanges(
  body: Record<string, unknown>,
): Partial<ProductFields> {
  const changes: Partial<ProductFields> = {};
  if (body.name !== undefined) {
    changes.name = parseName(body.name);
  }
  if (body.sku !== undefined) {
    changes.sku = parseSku(body.sku);
  }
  if (body.unit !== undefined) {
    changes.unit = parseUnit(body.unit);
  }
  if (Object.keys(changes).length === 0) {
    throw new InvalidProductError(
      'The body must be JSON with at least one of "name", "sku" and "unit"',
    );
  }
  return changes;
}

function parseName(value: unknown): string {
  const name = typeof value === "string" ? value.trim() : "";
  // Count characters, not UTF-16 units: an emoji can have two of them.
  if (name === "" || [...name].length > MAX_NAME_LENGTH) {
    throw new InvalidProductError(
      `"name" must be a string of 1 to ${MAX_NAME_LENGTH} characters`,
    );
  }
  return name;
}

function parseSku(value: unknown): string {
  // Check before the change to upper case: it can turn other letters into Latin ones.
  if (typeof value !== "string" || !/^[A-Za-z0-9._/-]{1,64}$/.test(value)) {
    throw new InvalidProductError(
      '"sku" must be a string of 1 to 64 characters: Latin letters, digits, ".", "_", "-" and "/"',
    );
  }
  return value.toUpperCase();
}

function parseUnit(value: unknown): Unit {
  const unit = UNITS.find((known) => known === value);
  if (unit === undefined) {
    throw new InvalidProductError(`"unit" must be one of: ${UNITS.join(", ")}`);
  }
  return unit;
}
