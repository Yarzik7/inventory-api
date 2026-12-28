import request from "supertest";
import { expect, onTestFinished, test } from "vitest";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../db/test-database.ts";
import { createEmployee } from "../employees/operations.ts";

const TEA = { name: "Чай", sku: "TEA-1", unit: "pcs" };

/** Returns an agent that sends the token of a logged-in employee. */
async function setUp() {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });
  const app = createApp(db);
  const password = await createEmployee(db, "olena");
  const { body } = await request(app)
    .post("/login")
    .send({ username: "olena", password });
  return request.agent(app).set("Authorization", `Bearer ${body.token}`);
}

test("POST /products returns the new product with a stock level of 0", async () => {
  const api = await setUp();

  const response = await api.post("/products").send(TEA);

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    name: "Чай",
    sku: "TEA-1",
    unit: "pcs",
    stockLevel: 0,
  });
});

test("POST /products removes the spaces around the name and returns the SKU in upper case", async () => {
  const api = await setUp();

  const response = await api
    .post("/products")
    .send({ ...TEA, name: "  Green tea \n", sku: "a.b_c-d/9" });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject({ name: "Green tea", sku: "A.B_C-D/9" });
});

test.each([
  ["a name of 200 characters", { name: ` ${"я".repeat(200)} ` }],
  ["a SKU of 1 character", { sku: "1" }],
  ["a SKU of 64 characters", { sku: "A".repeat(64) }],
  ["the unit pcs", { unit: "pcs" }],
  ["the unit kg", { unit: "kg" }],
  ["the unit g", { unit: "g" }],
  ["the unit l", { unit: "l" }],
  ["the unit ml", { unit: "ml" }],
  ["the unit m", { unit: "m" }],
])("POST /products accepts %s", async (_case, fields) => {
  const api = await setUp();

  const response = await api.post("/products").send({ ...TEA, ...fields });

  expect(response.status).toBe(201);
});

const INVALID_FIELDS: [string, Record<string, unknown>][] = [
  ["a name that is null", { name: null }],
  ["an empty name", { name: "" }],
  ["a name of only spaces", { name: "  " }],
  ["a name that is not a string", { name: 1 }],
  ["a name of 201 characters", { name: "я".repeat(201) }],
  ["a SKU that is null", { sku: null }],
  ["an empty SKU", { sku: "" }],
  ["a SKU that is not a string", { sku: 1 }],
  ["a SKU of 65 characters", { sku: "A".repeat(65) }],
  ["a SKU with a space", { sku: "TEA 1" }],
  ["a SKU with a line break at the end", { sku: "TEA\n" }],
  ["a SKU with Cyrillic letters", { sku: "ЧАЙ" }],
  // Both turn into Latin letters in upper case: "ı" into "I" and "ſ" into "S".
  ["a SKU with a dotless i", { sku: "\u0131" }],
  ["a SKU with a long s", { sku: "\u017F" }],
  ["a unit that is null", { unit: null }],
  ["an unknown unit", { unit: "box" }],
  ["a unit in upper case", { unit: "KG" }],
  ["a unit that is not a string", { unit: ["kg"] }],
];

test.each([
  ...INVALID_FIELDS,
  ["no name", { name: undefined }],
  ["no SKU", { sku: undefined }],
  ["no unit", { unit: undefined }],
])("POST /products returns 400 for %s", async (_case, fields) => {
  const api = await setUp();

  const response = await api.post("/products").send({ ...TEA, ...fields });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("POST /products returns 400 without a body", async () => {
  const api = await setUp();

  const response = await api.post("/products");

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("POST /products returns 409 for a taken SKU in any letter case", async () => {
  const api = await setUp();
  await api.post("/products").send({ ...TEA, sku: "tea-1" });

  const response = await api.post("/products").send({ ...TEA, sku: "Tea-1" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("two products can have the same name", async () => {
  const api = await setUp();
  await api.post("/products").send(TEA);

  const response = await api.post("/products").send({ ...TEA, sku: "TEA-2" });

  expect(response.status).toBe(201);
});

test("GET /products returns an empty list when there are no products", async () => {
  const api = await setUp();

  const response = await api.get("/products");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ products: [] });
});

test("GET /products sorts by name without regard to letter case, and then by SKU", async () => {
  const api = await setUp();
  for (const [name, sku] of [
    ["яблуко", "A-1"],
    ["чай", "T-3"],
    ["Їжа", "A-2"],
    ["ЧАЙ", "T-1"],
    ["Чай", "T-2"],
    ["Єнот", "A-3"],
    ["zinc", "A-4"],
    ["Apple", "A-5"],
    ["banana", "A-6"],
    ["Груша", "A-7"],
    ["ґудзик", "A-8"],
    ["Диня", "A-9"],
  ]) {
    await api.post("/products").send({ name, sku, unit: "kg" });
  }

  const response = await api.get("/products");

  expect(response.status).toBe(200);
  const listed = response.body.products as { name: string; sku: string }[];
  expect(listed.map(({ name, sku }) => `${name} ${sku}`)).toEqual([
    "Груша A-7",
    "ґудзик A-8",
    "Диня A-9",
    "Єнот A-3",
    "Їжа A-2",
    "ЧАЙ T-1",
    "Чай T-2",
    "чай T-3",
    "яблуко A-1",
    "Apple A-5",
    "banana A-6",
    "zinc A-4",
  ]);
});

test("GET /products and GET /products/:id return the product as it was created", async () => {
  const api = await setUp();
  const { body: tea } = await api.post("/products").send(TEA);
  const { body: milk } = await api
    .post("/products")
    .send({ name: "Молоко", sku: "MILK", unit: "l" });

  const list = await api.get("/products");
  const one = await api.get(`/products/${milk.id}`);

  expect(list.body).toEqual({ products: [milk, tea] });
  expect(one.status).toBe(200);
  expect(one.body).toEqual(milk);
});

const UNKNOWN_IDS = [
  "999",
  "0",
  "-1",
  "1.0",
  "01",
  "1e0",
  "0x1",
  "abc",
  "%201",
  "99999999999999999999",
  // This cannot be decoded.
  "%E0",
];

test.each(UNKNOWN_IDS)("GET /products/%s returns 404", async (id) => {
  const api = await setUp();
  await api.post("/products").send(TEA);

  const response = await api.get(`/products/${id}`);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test.each([
  ["name", { name: " Green tea " }, { name: "Green tea" }],
  ["SKU", { sku: "tea-2" }, { sku: "TEA-2" }],
  ["unit", { unit: "kg" }, { unit: "kg" }],
  [
    "name, SKU and unit",
    { name: "Green tea", sku: "TEA-2", unit: "kg" },
    { name: "Green tea", sku: "TEA-2", unit: "kg" },
  ],
])(
  "PATCH /products/:id changes only the fields that are sent: %s",
  async (_case, fields, changed) => {
    const api = await setUp();
    const { body: tea } = await api.post("/products").send(TEA);
    const { body: milk } = await api
      .post("/products")
      .send({ name: "Молоко", sku: "MILK", unit: "l" });

    const response = await api.patch(`/products/${tea.id}`).send(fields);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...tea, ...changed });
    const list = await api.get("/products");
    expect(list.body.products).toHaveLength(2);
    expect(list.body.products).toEqual(
      expect.arrayContaining([{ ...tea, ...changed }, milk]),
    );
  },
);

test.each(INVALID_FIELDS)(
  "PATCH /products/:id returns 400 for %s and changes nothing",
  async (_case, invalid) => {
    const api = await setUp();
    const { body: tea } = await api.post("/products").send(TEA);

    const response = await api
      .patch(`/products/${tea.id}`)
      .send({ name: "Green tea", sku: "TEA-2", unit: "kg", ...invalid });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect((await api.get(`/products/${tea.id}`)).body).toEqual(tea);
  },
);

test.each([
  ["without a body", undefined],
  ["for an empty object", {}],
  ["for a body with only other fields", { id: 5, stockLevel: 10 }],
])("PATCH /products/:id returns 400 %s", async (_case, body) => {
  const api = await setUp();
  const { body: tea } = await api.post("/products").send(TEA);

  const response = await api.patch(`/products/${tea.id}`).send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("PATCH /products/:id returns 409 for a taken SKU in any letter case and changes nothing", async () => {
  const api = await setUp();
  await api.post("/products").send(TEA);
  const { body: milk } = await api
    .post("/products")
    .send({ name: "Молоко", sku: "MILK", unit: "l" });

  const response = await api
    .patch(`/products/${milk.id}`)
    .send({ name: "Кефір", sku: "tea-1" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await api.get(`/products/${milk.id}`)).body).toEqual(milk);
});

test("PATCH /products/:id accepts the current SKU of the product", async () => {
  const api = await setUp();
  const { body: tea } = await api.post("/products").send(TEA);

  const response = await api
    .patch(`/products/${tea.id}`)
    .send({ sku: "tea-1" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual(tea);
});

test("DELETE /products/:id deletes only that product and never uses its id again", async () => {
  const api = await setUp();
  const { body: tea } = await api.post("/products").send(TEA);
  const { body: milk } = await api
    .post("/products")
    .send({ name: "Молоко", sku: "MILK", unit: "l" });

  const response = await api.delete(`/products/${milk.id}`);

  expect(response.status).toBe(204);
  expect(response.text).toBe("");
  expect((await api.get(`/products/${milk.id}`)).status).toBe(404);
  expect((await api.get("/products")).body).toEqual({ products: [tea] });
  // The SKU is free again, but the id is not.
  const { status, body: next } = await api
    .post("/products")
    .send({ name: "Молоко", sku: "MILK", unit: "l" });
  expect(status).toBe(201);
  expect(next.id).toBeGreaterThan(milk.id);
});

test.each(UNKNOWN_IDS)(
  "PATCH and DELETE /products/%s return 404 and change nothing",
  async (id) => {
    const api = await setUp();
    const { body: tea } = await api.post("/products").send(TEA);

    const patched = await api.patch(`/products/${id}`).send({ name: "Кава" });
    const deleted = await api.delete(`/products/${id}`);

    expect(patched.status).toBe(404);
    expect(patched.body).toEqual({ error: expect.any(String) });
    expect(deleted.status).toBe(404);
    expect(deleted.body).toEqual({ error: expect.any(String) });
    expect((await api.get("/products")).body).toEqual({ products: [tea] });
  },
);

test.each([
  ["post", "/products"],
  ["get", "/products"],
  ["get", "/products/1"],
  ["patch", "/products/1"],
  ["delete", "/products/1"],
] as const)("%s %s returns 401 without a token", async (method, path) => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
});
