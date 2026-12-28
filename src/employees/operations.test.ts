import { expect, onTestFinished, test } from "vitest";
import { createTestDatabase } from "../db/test-database.ts";
import { createEmployee } from "./operations.ts";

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
