import { createHash } from "node:crypto";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { employees, sessions } from "../db/schema.ts";
import { createTestDatabase } from "../db/test-database.ts";
import { createEmployee } from "../employees/operations.ts";

function setUp() {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });
  return { db, app: createApp(db) };
}

function setFakeTime(now: Date) {
  vi.useFakeTimers({ toFake: ["Date"], now });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

test("POST /login returns a token and the end of the session 18 hours later", async () => {
  setFakeTime(new Date("2026-03-01T10:00:00Z"));
  const { db, app } = setUp();
  const password = await createEmployee(db, "olena");

  const response = await request(app)
    .post("/login")
    .send({ username: "olena", password });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    // 32 bytes in base64url
    token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    expiresAt: "2026-03-02T04:00:00.000Z",
  });
});

test.each([
  ["a wrong password", "olena", "wrong"],
  ["an unknown username", "taras", "wrong"],
  ["a username that breaks the format rules", "o!", "wrong"],
])(
  "POST /login returns the same 401 for %s",
  async (_case, username, password) => {
    const { db, app } = setUp();
    await createEmployee(db, "olena");

    const response = await request(app)
      .post("/login")
      .send({ username, password });

    expect(response.status).toBe(401);
    expect(response.headers["www-authenticate"]).toBe("Bearer");
    expect(response.body).toEqual({ error: "Invalid username or password" });
  },
);

test("POST /login ignores the letter case of the username", async () => {
  const { db, app } = setUp();
  const password = await createEmployee(db, "Olena");

  const response = await request(app)
    .post("/login")
    .send({ username: "oLENA", password });

  expect(response.status).toBe(200);
});

test.each([
  ["is not valid JSON", '{"username":'],
  ["is empty", ""],
  ["is not an object", "[]"],
  ["has no username", '{"password":"x"}'],
  ["has no password", '{"username":"olena"}'],
  ["has an empty username", '{"username":"","password":"x"}'],
  ["has an empty password", '{"username":"olena","password":""}'],
  ["has a username that is not a string", '{"username":1,"password":"x"}'],
  ["has a password that is not a string", '{"username":"olena","password":{}}'],
])("POST /login returns 400 when the body %s", async (_case, body) => {
  const { app } = setUp();

  const response = await request(app)
    .post("/login")
    .type("application/json")
    .send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("the database stores the token and the password only as hashes", async () => {
  const { db, app } = setUp();
  const password = await createEmployee(db, "olena");
  const { body } = await request(app)
    .post("/login")
    .send({ username: "olena", password });

  const employee = db.select().from(employees).get();
  const session = db.select().from(sessions).get();

  expect(session?.tokenHash).toBe(
    createHash("sha256").update(body.token).digest("hex"),
  );
  // 16 bytes of salt and 32 bytes of hash in base64 without padding
  expect(employee?.passwordHash).toMatch(
    /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
  );
  const stored = JSON.stringify([employee, session]);
  expect(stored).not.toContain(body.token);
  expect(stored).not.toContain(password);
});

test("a successful login deletes all expired sessions and keeps the active ones", async () => {
  setFakeTime(new Date("2026-03-01T10:00:00Z"));
  const { db, app } = setUp();
  const olena = {
    username: "olena",
    password: await createEmployee(db, "olena"),
  };
  const taras = {
    username: "taras",
    password: await createEmployee(db, "taras"),
  };
  await request(app).post("/login").send(olena);
  vi.setSystemTime(new Date("2026-03-01T11:00:00Z"));
  await request(app).post("/login").send(olena);

  // The first session ends at exactly this moment.
  vi.setSystemTime(new Date("2026-03-02T04:00:00Z"));
  await request(app).post("/login").send(taras);

  const remaining = db
    .select()
    .from(sessions)
    .orderBy(sessions.expiresAt)
    .all();
  expect(remaining.map((session) => session.expiresAt)).toEqual([
    new Date("2026-03-02T05:00:00Z"),
    new Date("2026-03-02T22:00:00Z"),
  ]);
});
