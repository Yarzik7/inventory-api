import { expect, onTestFinished, test, vi } from "vitest";
import { employees } from "../db/schema.ts";
import { createTestDatabase } from "../db/test-database.ts";
import {
  createEmployee,
  deactivateEmployee,
  resetPassword,
} from "./operations.ts";

function setUp() {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });
  return db;
}

test("createEmployee generates a different password of 20 characters each time", async () => {
  const db = setUp();

  const first = await createEmployee(db, "olena");
  const second = await createEmployee(db, "taras");

  expect(first).toMatch(/^[A-Za-z0-9]{20}$/);
  expect(second).toMatch(/^[A-Za-z0-9]{20}$/);
  expect(second).not.toBe(first);
});

test.each(["abc", "a".repeat(32), "Olena.K_2-x"])(
  "createEmployee accepts the username %s",
  async (username) => {
    await expect(createEmployee(setUp(), username)).resolves.toBeTypeOf(
      "string",
    );
  },
);

test.each([
  "",
  "ab",
  "a".repeat(33),
  "olena k",
  "olena\n",
  "олена",
  // The Kelvin sign turns into a Latin "k" in lower case.
  "\u212Aate",
])("createEmployee rejects the username %j", async (username) => {
  await expect(createEmployee(setUp(), username)).rejects.toThrow(
    "A username must have 3 to 32 characters",
  );
});

test("createEmployee rejects a taken username in any letter case", async () => {
  const db = setUp();
  await createEmployee(db, "olena");

  await expect(createEmployee(db, "OLENA")).rejects.toThrow(
    'The username "olena" is already taken',
  );
});

test("resetPassword generates a new password of 20 characters", async () => {
  const db = setUp();
  const first = await createEmployee(db, "olena");

  const second = await resetPassword(db, "olena");

  expect(second).toMatch(/^[A-Za-z0-9]{20}$/);
  expect(second).not.toBe(first);
});

test.each([
  ["resetPassword", "taras", resetPassword],
  ["resetPassword", "o!", resetPassword],
  // The Kelvin sign turns into a Latin "k" in lower case.
  ["resetPassword", "\u212Aate", resetPassword],
  ["deactivateEmployee", "taras", deactivateEmployee],
  ["deactivateEmployee", "o!", deactivateEmployee],
  ["deactivateEmployee", "\u212Aate", deactivateEmployee],
])("%s rejects the unknown username %j", async (_name, username, operation) => {
  const db = setUp();
  await createEmployee(db, "kate");

  await expect(async () => operation(db, username)).rejects.toThrow(
    `There is no employee with the username "${username}"`,
  );
});

test.each([
  ["resetPassword", resetPassword],
  ["deactivateEmployee", deactivateEmployee],
])(
  "%s fails for a deactivated employee and changes nothing",
  async (_name, operation) => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-03-01T10:00:00Z"),
    });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const db = setUp();
    await createEmployee(db, "olena");
    deactivateEmployee(db, "olena");
    const before = db.select().from(employees).all();
    expect(before[0].deactivatedAt).toEqual(new Date("2026-03-01T10:00:00Z"));

    vi.setSystemTime(new Date("2026-03-02T10:00:00Z"));
    await expect(async () => operation(db, "OLENA")).rejects.toThrow(
      'The employee "olena" is already deactivated',
    );

    expect(db.select().from(employees).all()).toEqual(before);
  },
);

test("the username of a deactivated employee stays taken", async () => {
  const db = setUp();
  await createEmployee(db, "olena");
  deactivateEmployee(db, "olena");

  await expect(createEmployee(db, "olena")).rejects.toThrow(
    'The username "olena" is already taken',
  );
});
