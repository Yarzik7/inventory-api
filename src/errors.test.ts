import express from "express";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "./app.ts";
import { createTestDatabase } from "./db/test-database.ts";
import { registerErrorHandlers } from "./errors.ts";

test("an unknown path returns 401 without a token", async () => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db)).get("/unknown");

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("a malformed body is not logged, because it can contain a password", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => log.mockRestore());
  const app = express();
  app.use(express.json());
  registerErrorHandlers(app);

  const response = await request(app)
    .post("/")
    .type("application/json")
    .send('{"password":"secret"');

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "Invalid JSON" });
  expect(log).not.toHaveBeenCalled();
});

test("a body with broken compression returns 400 as JSON", async () => {
  const app = express();
  app.use(express.json());
  registerErrorHandlers(app);

  const response = await request(app)
    .post("/")
    .type("application/json")
    .set("Content-Encoding", "gzip")
    .send('{"not":"gzip"}');

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "Bad Request" });
});

test("a body that is too large returns 413 as JSON", async () => {
  const app = express();
  app.use(express.json({ limit: 10 }));
  registerErrorHandlers(app);

  const response = await request(app).post("/").send({ text: "too large" });

  expect(response.status).toBe(413);
  expect(response.body).toEqual({ error: "Payload Too Large" });
});

test("a path parameter that cannot be decoded returns 404 as JSON", async () => {
  const app = express();
  app.get("/things/:id", (_req, res) => {
    res.end();
  });
  registerErrorHandlers(app);

  const response = await request(app).get("/things/%E0");

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Not found" });
});

test("an unexpected error returns 500 as JSON without details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => log.mockRestore());
  const app = express();
  app.get("/fail", () => {
    throw new Error("secret detail");
  });
  registerErrorHandlers(app);

  const response = await request(app).get("/fail");

  expect(response.status).toBe(500);
  expect(response.body).toEqual({ error: "Internal server error" });
  expect(log).toHaveBeenCalledOnce();
});
