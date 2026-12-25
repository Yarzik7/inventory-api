import { expect, test } from "vitest";
import { loadConfig } from "./config.ts";

test("uses the defaults when the variables are missing or empty", () => {
  const defaults = { port: 3000, databasePath: "./data/inventory.db" };

  expect(loadConfig({})).toEqual(defaults);
  expect(loadConfig({ PORT: "", DATABASE_PATH: "" })).toEqual(defaults);
});

test("reads the variables", () => {
  expect(loadConfig({ PORT: "8080", DATABASE_PATH: "./other.db" })).toEqual({
    port: 8080,
    databasePath: "./other.db",
  });
});

test.each(["abc", "0", "65536", "-1", "30.5", "1e3"])(
  "rejects PORT=%s",
  (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(/PORT must be/);
  },
);
