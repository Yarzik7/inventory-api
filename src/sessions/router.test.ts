import { createHash } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { employees, sessions } from "../db/schema.ts";
import { createTestDatabase } from "../db/test-database.ts";
import {
  createEmployee,
  deactivateEmployee,
  resetPassword,
} from "../employees/operations.ts";
import { verifyPassword } from "../employees/password.ts";

// Keeps the real functions, but lets a test pause a login in verifyPassword.
vi.mock(import("../employees/password.ts"), { spy: true });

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

async function logIn(app: Express, username: string, password: string) {
  const response = await request(app)
    .post("/login")
    .send({ username, password });
  expect(response.status).toBe(200);
  return response.body.token as string;
}

/** An unknown path: 404 means that the token was accepted, 401 that it was not. */
async function getStatusWithToken(app: Express, token: string) {
  const response = await request(app)
    .get("/unknown")
    .set("Authorization", `Bearer ${token}`);
  return response.status;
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

test("an unknown path returns 404 as JSON with a valid token", async () => {
  const { db, app } = setUp();
  const token = await logIn(app, "olena", await createEmployee(db, "olena"));

  const response = await request(app)
    .get("/unknown")
    .set("Authorization", `Bearer ${token}`);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Not found" });
});

test("a token works until 18 hours after login, and its use does not extend the session", async () => {
  setFakeTime(new Date("2026-03-01T10:00:00Z"));
  const { db, app } = setUp();
  const token = await logIn(app, "olena", await createEmployee(db, "olena"));

  vi.setSystemTime(new Date("2026-03-02T03:59:59.999Z"));
  expect(await getStatusWithToken(app, token)).toBe(404);

  vi.setSystemTime(new Date("2026-03-02T04:00:00.000Z"));
  expect(await getStatusWithToken(app, token)).toBe(401);
});

test("POST /logout ends the current session immediately", async () => {
  const { db, app } = setUp();
  const token = await logIn(app, "olena", await createEmployee(db, "olena"));
  const logOut = () =>
    request(app).post("/logout").set("Authorization", `Bearer ${token}`);

  const response = await logOut();

  expect(response.status).toBe(204);
  expect(response.text).toBe("");
  expect(await getStatusWithToken(app, token)).toBe(401);
  expect((await logOut()).status).toBe(401);
});

test("POST /logout keeps the other sessions of the employee", async () => {
  const { db, app } = setUp();
  const password = await createEmployee(db, "olena");
  const first = await logIn(app, "olena", password);
  const second = await logIn(app, "olena", password);

  await request(app).post("/logout").set("Authorization", `Bearer ${first}`);

  expect(await getStatusWithToken(app, first)).toBe(401);
  expect(await getStatusWithToken(app, second)).toBe(404);
});

test.each([
  ["there is no header", undefined],
  ["the scheme is not Bearer", (token: string) => `Basic ${token}`],
  ["there is no scheme", (token: string) => token],
  ["there is no token", () => "Bearer"],
  ["the token is invalid", () => "Bearer invalid"],
])("a protected path returns 401 when %s", async (_case, createHeader) => {
  const { db, app } = setUp();
  const token = await logIn(app, "olena", await createEmployee(db, "olena"));
  const pending = request(app).get("/unknown");
  if (createHeader) {
    pending.set("Authorization", createHeader(token));
  }

  const response = await pending;

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
  expect(response.body).toEqual({ error: "A valid token is required" });
});

test("the name of the Bearer scheme ignores letter case", async () => {
  const { db, app } = setUp();
  const token = await logIn(app, "olena", await createEmployee(db, "olena"));

  const response = await request(app)
    .get("/unknown")
    .set("Authorization", `bearer ${token}`);

  expect(response.status).toBe(404);
});

test.each(["/unknown", "/logout"])(
  "POST %s with a malformed body and no token returns 401, not 400",
  async (path) => {
    const { app } = setUp();

    const response = await request(app)
      .post(path)
      .type("application/json")
      .send('{"broken":');

    expect(response.status).toBe(401);
  },
);

test("a password reset ends all sessions of the employee and replaces the password", async () => {
  const { db, app } = setUp();
  const oldPassword = await createEmployee(db, "olena");
  const first = await logIn(app, "olena", oldPassword);
  const second = await logIn(app, "olena", oldPassword);
  const other = await logIn(app, "taras", await createEmployee(db, "taras"));

  const newPassword = await resetPassword(db, "OLENA");

  expect(await getStatusWithToken(app, first)).toBe(401);
  expect(await getStatusWithToken(app, second)).toBe(401);
  expect(await getStatusWithToken(app, other)).toBe(404);
  const oldLogin = await request(app)
    .post("/login")
    .send({ username: "olena", password: oldPassword });
  expect(oldLogin.status).toBe(401);
  const newToken = await logIn(app, "olena", newPassword);
  expect(await getStatusWithToken(app, newToken)).toBe(404);
});

test("a deactivation ends all sessions of the employee and prevents a new login", async () => {
  const { db, app } = setUp();
  const password = await createEmployee(db, "olena");
  const first = await logIn(app, "olena", password);
  const second = await logIn(app, "olena", password);
  const other = await logIn(app, "taras", await createEmployee(db, "taras"));

  deactivateEmployee(db, "OLENA");

  expect(await getStatusWithToken(app, first)).toBe(401);
  expect(await getStatusWithToken(app, second)).toBe(401);
  expect(await getStatusWithToken(app, other)).toBe(404);
  const response = await request(app)
    .post("/login")
    .send({ username: "olena", password });
  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
  expect(response.body).toEqual({ error: "Invalid username or password" });
});

test.each([
  ["a password reset", resetPassword],
  ["a deactivation", deactivateEmployee],
])(
  "a login in progress during %s does not create a session",
  async (_case, operation) => {
    const { db, app } = setUp();
    const password = await createEmployee(db, "olena");
    vi.mocked(verifyPassword).mockImplementationOnce(async (...args) => {
      const matches = await verifyPassword(...args);
      await operation(db, "olena");
      return matches;
    });

    const response = await request(app)
      .post("/login")
      .send({ username: "olena", password });

    expect(response.status).toBe(401);
  },
);
