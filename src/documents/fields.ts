export interface NewLine {
  productId: number;
  /** Not checked yet: the rules depend on the unit of the product. */
  quantity: unknown;
}

export interface NewDocument {
  note: string | null;
  lines: NewLine[];
}

const MAX_NOTE_LENGTH = 500;
const MAX_LINES = 100;

/** The data that a client sent for a document breaks the rules. */
export class InvalidDocumentError extends Error {}

/**
 * Checks everything that does not depend on the products in the database.
 * Returns the note in the form in which it is stored.
 */
export function parseNewDocument(body: Record<string, unknown>): NewDocument {
  return { note: parseNote(body.note), lines: parseLines(body.lines) };
}

function parseNote(value: unknown): string | null {
  if (value === undefined) {
    return null;
  }
  const note = typeof value === "string" ? value.trim() : undefined;
  // Count characters, not UTF-16 units: an emoji can have two of them.
  if (note === undefined || [...note].length > MAX_NOTE_LENGTH) {
    throw new InvalidDocumentError(
      `"note" must be a string of at most ${MAX_NOTE_LENGTH} characters`,
    );
  }
  return note === "" ? null : note;
}

function parseLines(value: unknown): NewLine[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_LINES) {
    throw new InvalidDocumentError(
      `"lines" must be a list of 1 to ${MAX_LINES} lines`,
    );
  }
  const lines = value.map(parseLine);
  const productIds = new Set<number>();
  for (const { productId } of lines) {
    if (productIds.has(productId)) {
      throw new InvalidDocumentError(
        `The product ${productId} is in more than one line`,
      );
    }
    productIds.add(productId);
  }
  return lines;
}

function parseLine(value: unknown): NewLine {
  // A line that is not an object has no "productId" either.
  const { productId, quantity } = (value ?? {}) as Record<string, unknown>;
  if (typeof productId !== "number" || !Number.isSafeInteger(productId)) {
    throw new InvalidDocumentError(
      'Each line must have a "productId" that is the id of a product',
    );
  }
  return { productId, quantity };
}
