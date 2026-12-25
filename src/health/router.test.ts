import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../db/test-database.ts";

test("GET /health returns 200 when the database is available", async () => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /health returns 503 when the database is unavailable", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => log.mockRestore());
  const db = createTestDatabase();
  db.$client.close();

  const response = await request(createApp(db)).get("/health");

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: "error" });
  expect(log).toHaveBeenCalledOnce();
});
