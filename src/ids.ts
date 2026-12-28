/** Returns undefined if the text is not a valid id. */
export function parseId(text: string): number | undefined {
  const id = /^[1-9][0-9]*$/.test(text) ? Number(text) : undefined;
  return Number.isSafeInteger(id) ? id : undefined;
}
