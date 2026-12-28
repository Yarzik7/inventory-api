import type { Unit } from "./fields.ts";

export const MAX_QUANTITY = 1_000_000;

const THOUSANDTHS = 1000;
const FRACTIONAL_UNITS: readonly Unit[] = ["kg", "l", "m"];

export function allowsFractions(unit: Unit): boolean {
  return FRACTIONAL_UNITS.includes(unit);
}

/**
 * Returns the quantity of a movement in the form in which it is stored, or
 * undefined if it breaks the rules for this unit.
 */
export function toThousandths(value: unknown, unit: Unit): number | undefined {
  if (typeof value !== "number" || !(value > 0 && value <= MAX_QUANTITY)) {
    return undefined;
  }
  const thousandths = Math.round(value * THOUSANDTHS);
  // The value has more than 3 decimal places if the rounding changed it.
  const isExact = fromThousandths(thousandths) === value;
  return isExact && (allowsFractions(unit) || Number.isInteger(value))
    ? thousandths
    : undefined;
}

/** Returns a stored quantity in the unit of the product. */
export function fromThousandths(thousandths: number): number {
  return thousandths / THOUSANDTHS;
}
