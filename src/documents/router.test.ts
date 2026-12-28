import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../db/test-database.ts";
import { createEmployee } from "../employees/operations.ts";

type Api = Awaited<ReturnType<typeof setUp>>;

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

/** Creates a product with this SKU and returns its id. */
async function createProduct(api: Api, sku: string, unit: string) {
  const response = await api
    .post("/products")
    .send({ name: `Product ${sku}`, sku, unit });
  expect(response.status).toBe(201);
  return response.body.id as number;
}

test("POST /receipts returns the new receipt, and GET /receipts/:id returns the same", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-03-01T10:00:00Z"),
  });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const api = await setUp();
  const tea = await createProduct(api, "TEA", "pcs");
  const milk = await createProduct(api, "MILK", "l");

  const response = await api.post("/receipts").send({
    note: "  Invoice 17 \n",
    lines: [
      { productId: milk, quantity: 1.125 },
      { productId: tea, quantity: 20 },
    ],
    // The server sets these.
    id: 500,
    employee: "taras",
    employeeId: 2,
    recordedAt: "2020-01-01T00:00:00.000Z",
  });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    recordedAt: "2026-03-01T10:00:00.000Z",
    employee: "olena",
    note: "Invoice 17",
    lines: [
      {
        productId: milk,
        sku: "MILK",
        name: "Product MILK",
        unit: "l",
        quantity: 1.125,
      },
      {
        productId: tea,
        sku: "TEA",
        name: "Product TEA",
        unit: "pcs",
        quantity: 20,
      },
    ],
  });
  expect(response.body.id).not.toBe(500);
  const opened = await api.get(`/receipts/${response.body.id}`);
  expect(opened.status).toBe(200);
  expect(opened.body).toEqual(response.body);
});

/** Records a receipt and returns the response. */
function receive(api: Api, productId: number, quantity: unknown) {
  return api.post("/receipts").send({ lines: [{ productId, quantity }] });
}

test.each([
  ["kg", 0.001],
  ["l", 0.29],
  ["m", 999_999.999],
  ["kg", 1_000_000],
  ["pcs", 1],
  ["g", 1_000_000],
  ["ml", 5.0],
])(
  "POST /receipts accepts and returns a quantity in %s: %s",
  async (unit, quantity) => {
    const api = await setUp();
    const id = await createProduct(api, "A", unit);

    const response = await receive(api, id, quantity);

    expect(response.status).toBe(201);
    expect(response.body.lines[0].quantity).toBe(quantity);
  },
);

test.each([
  ["kg", 0],
  ["kg", -1],
  ["kg", 0.0001],
  ["kg", 1.2345],
  ["l", 1.0001],
  ["m", 999_999.9999],
  ["kg", 1_000_000.001],
  ["pcs", 1_000_001],
  ["pcs", 1.5],
  ["g", 0.5],
  ["ml", 0.001],
  ["kg", "1"],
  ["kg", null],
  ["kg", undefined],
  ["kg", true],
  ["kg", [1]],
])(
  "POST /receipts returns 400 for a quantity in %s: %j",
  async (unit, quantity) => {
    const api = await setUp();
    const id = await createProduct(api, "A", unit);

    const response = await receive(api, id, quantity);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
  },
);

test("POST /receipts returns 400 for a number that is too large for JavaScript", async () => {
  const api = await setUp();
  const id = await createProduct(api, "A", "kg");

  const response = await api
    .post("/receipts")
    .type("application/json")
    .send(`{"lines":[{"productId":${id},"quantity":1e999}]}`);

  expect(response.status).toBe(400);
});

test.each([
  ["missing", undefined],
  ["null", null],
  ["not an array", { productId: 1, quantity: 1 }],
  ["empty", []],
  ["a list with null", [null]],
  ["a list with a number", [1]],
  ["without a product", [{ quantity: 1 }]],
  ["for an unknown product", [{ productId: 999, quantity: 1 }]],
  ["for a product id that is a string", [{ productId: "1", quantity: 1 }]],
  ["for a product id that is a fraction", [{ productId: 1.5, quantity: 1 }]],
  [
    "for the same product twice",
    [
      { productId: 1, quantity: 1 },
      { productId: 1, quantity: 2 },
    ],
  ],
])("POST /receipts returns 400 when the lines are %s", async (_case, lines) => {
  const api = await setUp();
  expect(await createProduct(api, "A", "kg")).toBe(1);

  const response = await api.post("/receipts").send({ lines });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("POST /receipts returns 400 without a body", async () => {
  const api = await setUp();

  const response = await api.post("/receipts");

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("POST /receipts accepts 100 lines, but not 101", async () => {
  const api = await setUp();
  const lines: { productId: number; quantity: number }[] = [];
  for (let i = 1; i <= 101; i++) {
    lines.push({
      productId: await createProduct(api, `P${i}`, "pcs"),
      quantity: i,
    });
  }

  const tooMany = await api.post("/receipts").send({ lines });
  const allowed = await api
    .post("/receipts")
    .send({ lines: lines.slice(0, 100) });

  expect(tooMany.status).toBe(400);
  expect(tooMany.body).toEqual({ error: expect.any(String) });
  expect(allowed.status).toBe(201);
  expect(allowed.body.lines).toHaveLength(100);
});

test.each([
  ["missing", undefined, null],
  ["empty", "", null],
  ["only spaces", " \n ", null],
  [
    "500 characters without the spaces around it",
    ` ${"😀".repeat(500)} `,
    "😀".repeat(500),
  ],
])("POST /receipts accepts a note that is %s", async (_case, note, stored) => {
  const api = await setUp();
  const productId = await createProduct(api, "A", "kg");

  const response = await api
    .post("/receipts")
    .send({ note, lines: [{ productId, quantity: 1 }] });

  expect(response.status).toBe(201);
  expect(response.body.note).toBe(stored);
});

test.each([
  ["501 characters", "я".repeat(501)],
  ["a number", 1],
  ["null", null],
  ["an object", {}],
])("POST /receipts returns 400 for a note that is %s", async (_case, note) => {
  const api = await setUp();
  const productId = await createProduct(api, "A", "kg");

  const response = await api
    .post("/receipts")
    .send({ note, lines: [{ productId, quantity: 1 }] });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test.each([
  "999",
  "0",
  "-1",
  "1.0",
  "01",
  "abc",
  "99999999999999999999",
  "%E0",
])("GET /receipts/%s returns 404", async (id) => {
  const api = await setUp();
  await receive(api, await createProduct(api, "A", "kg"), 1);

  const response = await api.get(`/receipts/${id}`);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test.each([
  ["post", "/receipts"],
  ["get", "/receipts/1"],
] as const)("%s %s returns 401 without a token", async (method, path) => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
});
