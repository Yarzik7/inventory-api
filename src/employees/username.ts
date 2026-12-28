/**
 * Returns the username in the form in which it is stored, or undefined if it
 * breaks the format rules.
 */
export function normalizeUsername(username: string): string | undefined {
  // Check before the change to lower case: it can turn other letters into Latin ones.
  return /^[A-Za-z0-9._-]{3,32}$/.test(username)
    ? username.toLowerCase()
    : undefined;
}
