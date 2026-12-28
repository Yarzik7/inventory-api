import {
  type Argon2Parameters,
  argon2,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const argon2Async = promisify(argon2);

/** The parameters for new hashes. The memory is in KiB. */
const PARAMETERS = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };
const SALT_BYTES = 16;

const PASSWORD_LENGTH = 20;
const PASSWORD_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function generatePassword(): string {
  return Array.from(
    { length: PASSWORD_LENGTH },
    () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)],
  ).join("");
}

/** Returns the hash together with its salt and parameters, in the PHC string format. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await argon2Async("argon2id", {
    ...PARAMETERS,
    message: password,
    nonce: salt,
  });
  return formatHash(salt, hash);
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const { hash, ...parameters } = parseHash(storedHash);
  const actual = await argon2Async("argon2id", {
    ...parameters,
    message: password,
  });
  return timingSafeEqual(actual, hash);
}

function formatHash(salt: Buffer, hash: Buffer): string {
  const { memory, passes, parallelism } = PARAMETERS;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${toBase64(salt)}$${toBase64(hash)}`;
}

function parseHash(
  value: string,
): Omit<Argon2Parameters, "message"> & { hash: Buffer } {
  const match =
    /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(value);
  if (!match) {
    throw new Error("A stored password hash has an unknown format");
  }
  const [, memory, passes, parallelism, salt, encodedHash] = match;
  const hash = Buffer.from(encodedHash, "base64");
  return {
    nonce: Buffer.from(salt, "base64"),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: hash.length,
    hash,
  };
}

/**
 * A hash with the current parameters that belongs to no employee. Verify against
 * it when there is no employee, so that the response time does not show that.
 */
export const PLACEHOLDER_HASH = formatHash(
  Buffer.alloc(SALT_BYTES),
  Buffer.alloc(PARAMETERS.tagLength),
);

/** The PHC string format uses base64 without padding. */
function toBase64(bytes: Buffer): string {
  return bytes.toString("base64").replaceAll("=", "");
}
