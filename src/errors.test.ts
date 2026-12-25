import express from "express";
import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "./app.ts";
import { createTestDatabase } from "./db/test-database.ts";
import { registerErrorHandlers } from "./errors.ts";

test("an unknown path returns 404 as JSON", async () => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db)).get("/unknown");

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
