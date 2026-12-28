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

/** Creates a product with this stock level and returns its id. */
async function createProduct(
  api: Api,
  sku: string,
  unit: string,
  stockLevel: number,
) {
  const response = await api
    .post("/products")
    .send({ name: `Product ${sku}`, sku, unit });
  expect(response.status).toBe(201);
  const productId = response.body.id as number;
  if (stockLevel > 0) {
    await receive(api, productId, stockLevel);
  }
  return productId;
}

/** Records a receipt of one product and returns the receipt. */
async function receive(api: Api, productId: number, quantity: number) {
  const response = await api
    .post("/receipts")
    .send({ lines: [{ productId, quantity }] });
  expect(response.status).toBe(201);
  return response.body;
}

/** Records a withdrawal of one product and returns the response. */
function withdraw(api: Api, productId: number, quantity: unknown) {
  return api.post("/withdrawals").send({ lines: [{ productId, quantity }] });
}

async function getStockLevel(api: Api, productId: number) {
  const response = await api.get(`/products/${productId}`);
  expect(response.status).toBe(200);
  return response.body.stockLevel;
}

test("POST /withdrawals returns the new withdrawal, and GET /withdrawals/:id returns the same", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-03-01T10:00:00Z"),
  });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const api = await setUp();
  const tea = await createProduct(api, "TEA", "pcs", 20);
  const milk = await createProduct(api, "MILK", "l", 5);

  const response = await api.post("/withdrawals").send({
    note: "  Damaged \n",
    lines: [
      { productId: milk, quantity: 1.125 },
      { productId: tea, quantity: 3 },
    ],
  });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: expect.any(Number),
    recordedAt: "2026-03-01T10:00:00.000Z",
    employee: "olena",
    note: "Damaged",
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
        quantity: 3,
      },
    ],
  });
  const opened = await api.get(`/withdrawals/${response.body.id}`);
  expect(opened.status).toBe(200);
  expect(opened.body).toEqual(response.body);
});

test("withdrawals decrease the stock levels exactly, down to 0", async () => {
  const api = await setUp();
  const flour = await createProduct(api, "FLOUR", "kg", 0.1);
  await receive(api, flour, 0.2);
  const milk = await createProduct(api, "MILK", "l", 5);
  const tea = await createProduct(api, "TEA", "pcs", 20);

  const response = await api.post("/withdrawals").send({
    lines: [
      { productId: flour, quantity: 0.3 },
      { productId: tea, quantity: 3 },
    ],
  });

  expect(response.status).toBe(201);
  const { body } = await api.get("/products");
  expect(
    body.products.map((product: { sku: string; stockLevel: number }) => [
      product.sku,
      product.stockLevel,
    ]),
  ).toEqual([
    ["FLOUR", 0],
    ["MILK", 5],
    ["TEA", 17],
  ]);
  expect(await getStockLevel(api, flour)).toBe(0);
  expect(await getStockLevel(api, milk)).toBe(5);
  expect(await getStockLevel(api, tea)).toBe(17);
});

test.each([
  ["kg", 1.5, 1.501],
  ["pcs", 3, 4],
  ["l", 0, 0.001],
])(
  "a withdrawal of slightly more than is in stock returns 409, in %s",
  async (unit, stockLevel, quantity) => {
    const api = await setUp();
    const id = await createProduct(api, "A", unit, stockLevel);

    const response = await withdraw(api, id, quantity);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: expect.any(String),
      shortages: [
        {
          productId: id,
          sku: "A",
          name: "Product A",
          unit,
          requested: quantity,
          available: stockLevel,
        },
      ],
    });
    expect(await getStockLevel(api, id)).toBe(stockLevel);
  },
);

test("a rejected withdrawal lists every product that is short, and only those, and records nothing", async () => {
  const api = await setUp();
  const flour = await createProduct(api, "FLOUR", "kg", 1.5);
  const milk = await createProduct(api, "MILK", "l", 5);
  const tea = await createProduct(api, "TEA", "pcs", 0);
  const getState = async () => ({
    products: (await api.get("/products")).body,
    flour: (await api.get(`/products/${flour}/movements`)).body,
    milk: (await api.get(`/products/${milk}/movements`)).body,
    tea: (await api.get(`/products/${tea}/movements`)).body,
  });
  const before = await getState();

  const response = await api.post("/withdrawals").send({
    lines: [
      { productId: tea, quantity: 2 },
      { productId: milk, quantity: 5 },
      { productId: flour, quantity: 1.75 },
    ],
  });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: expect.any(String),
    shortages: [
      {
        productId: tea,
        sku: "TEA",
        name: "Product TEA",
        unit: "pcs",
        requested: 2,
        available: 0,
      },
      {
        productId: flour,
        sku: "FLOUR",
        name: "Product FLOUR",
        unit: "kg",
        requested: 1.75,
        available: 1.5,
      },
    ],
  });
  expect(await getState()).toEqual(before);
});

test.each([
  ["no lines", () => ({ lines: [] })],
  ["an unknown product", () => ({ lines: [{ productId: 999, quantity: 1 }] })],
  [
    "the same product twice",
    (productId: number) => ({
      lines: [
        { productId, quantity: 1 },
        { productId, quantity: 2 },
      ],
    }),
  ],
  [
    "the quantity 0",
    (productId: number) => ({ lines: [{ productId, quantity: 0 }] }),
  ],
  [
    "a negative quantity",
    (productId: number) => ({ lines: [{ productId, quantity: -1 }] }),
  ],
  [
    "too many decimal places",
    (productId: number) => ({ lines: [{ productId, quantity: 0.0001 }] }),
  ],
  [
    "a quantity over the limit",
    (productId: number) => ({ lines: [{ productId, quantity: 1_000_001 }] }),
  ],
  [
    "a note that is too long",
    (productId: number) => ({
      note: "a".repeat(501),
      lines: [{ productId, quantity: 1 }],
    }),
  ],
])(
  "POST /withdrawals returns 400 for %s and records nothing",
  async (_case, createBody) => {
    const api = await setUp();
    const flour = await createProduct(api, "FLOUR", "kg", 5);

    const response = await api.post("/withdrawals").send(createBody(flour));

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(await getStockLevel(api, flour)).toBe(5);
  },
);

test("invalid data in one line returns 400 also when another line is short", async () => {
  const api = await setUp();
  const flour = await createProduct(api, "FLOUR", "kg", 1);
  const tea = await createProduct(api, "TEA", "pcs", 1);

  const response = await api.post("/withdrawals").send({
    lines: [
      { productId: flour, quantity: 2 },
      { productId: tea, quantity: 0.5 },
    ],
  });

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("the history shows receipts and withdrawals together, the newest first", async () => {
  const api = await setUp();
  const flour = await createProduct(api, "FLOUR", "kg", 0);
  const first = await receive(api, flour, 5);
  const second = await withdraw(api, flour, 1.5);
  const third = await receive(api, flour, 2);
  const fourth = await withdraw(api, flour, 5.5);

  const response = await api.get(`/products/${flour}/movements`);

  expect(
    response.body.movements.map(
      (movement: { documentId: number; type: string; quantity: number }) => [
        movement.documentId,
        movement.type,
        movement.quantity,
      ],
    ),
  ).toEqual([
    [fourth.body.id, "withdrawal", 5.5],
    [third.id, "receipt", 2],
    [second.body.id, "withdrawal", 1.5],
    [first.id, "receipt", 5],
  ]);
});

test("receipts and withdrawals share one sequence of numbers, but not their paths", async () => {
  const api = await setUp();
  const flour = await createProduct(api, "FLOUR", "kg", 0);
  const receipt = await receive(api, flour, 5);
  const withdrawal = await withdraw(api, flour, 1);
  const nextReceipt = await receive(api, flour, 1);

  expect(withdrawal.body.id).toBe(receipt.id + 1);
  expect(nextReceipt.id).toBe(receipt.id + 2);
  for (const path of [
    `/withdrawals/${receipt.id}`,
    `/receipts/${withdrawal.body.id}`,
    "/withdrawals/999",
    "/withdrawals/abc",
  ]) {
    const response = await api.get(path);
    expect(response.status, path).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  }
});

test.each([
  ["post", "/withdrawals"],
  ["get", "/withdrawals/1"],
] as const)("%s %s returns 401 without a token", async (method, path) => {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });

  const response = await request(createApp(db))[method](path);

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
});
