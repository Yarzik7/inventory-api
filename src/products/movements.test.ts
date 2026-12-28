import request from "supertest";
import { expect, onTestFinished, test, vi } from "vitest";
import { createApp } from "../app.ts";
import { createTestDatabase } from "../db/test-database.ts";
import { createEmployee, deactivateEmployee } from "../employees/operations.ts";

type Api = Awaited<ReturnType<typeof setUp>>["api"];

async function setUp() {
  const db = createTestDatabase();
  onTestFinished(() => {
    db.$client.close();
  });
  const app = createApp(db);
  /** Creates an employee and returns an agent that sends their token. */
  const logInAs = async (username: string) => {
    const password = await createEmployee(db, username);
    const { body } = await request(app)
      .post("/login")
      .send({ username, password });
    return request.agent(app).set("Authorization", `Bearer ${body.token}`);
  };
  return { db, logInAs, api: await logInAs("olena") };
}

/** Creates a product with this SKU and returns it. */
async function createProduct(api: Api, sku: string, unit = "kg") {
  const response = await api.post("/products").send({ name: sku, sku, unit });
  expect(response.status).toBe(201);
  return response.body;
}

/** Records a receipt of one product and returns the receipt. */
async function receive(
  api: Api,
  productId: number,
  quantity: number,
  note?: string,
) {
  const response = await api
    .post("/receipts")
    .send({ note, lines: [{ productId, quantity }] });
  expect(response.status).toBe(201);
  return response.body;
}

test("receipts increase the stock levels exactly, and other products stay at 0", async () => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");
  const milk = await createProduct(api, "MILK", "l");
  const tea = await createProduct(api, "TEA", "pcs");
  await receive(api, flour.id, 0.1);

  const response = await api.post("/receipts").send({
    lines: [
      { productId: flour.id, quantity: 0.2 },
      { productId: tea.id, quantity: 20 },
    ],
  });

  expect(response.status).toBe(201);
  expect((await api.get("/products")).body).toEqual({
    products: [
      { ...flour, stockLevel: 0.3 },
      { ...milk, stockLevel: 0 },
      { ...tea, stockLevel: 20 },
    ],
  });
  expect((await api.get(`/products/${flour.id}`)).body.stockLevel).toBe(0.3);
  expect((await api.get(`/products/${milk.id}`)).body.stockLevel).toBe(0);
});

test.each([
  ["quantity", (milkId: number) => ({ productId: milkId, quantity: 0.0001 })],
  ["product", () => ({ productId: 999, quantity: 1 })],
])(
  "a receipt with an invalid %s in one line records nothing",
  async (_case, createInvalidLine) => {
    const { api } = await setUp();
    const flour = await createProduct(api, "FLOUR");
    const milk = await createProduct(api, "MILK", "l");

    const response = await api.post("/receipts").send({
      lines: [{ productId: flour.id, quantity: 1 }, createInvalidLine(milk.id)],
    });

    expect(response.status).toBe(400);
    expect((await api.get("/products")).body).toEqual({
      products: [flour, milk],
    });
    expect((await api.get(`/products/${flour.id}/movements`)).body).toEqual({
      movements: [],
      nextBefore: null,
    });
  },
);

test("GET /products/:id/movements returns the movements of only that product, the newest first", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-03-01T10:00:00Z"),
  });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { api, logInAs } = await setUp();
  const taras = await logInAs("taras");
  const flour = await createProduct(api, "FLOUR");
  const milk = await createProduct(api, "MILK", "l");
  const first = await receive(api, flour.id, 1.5, "Invoice 17");
  await receive(api, milk.id, 7);
  // The clock of the server can go back. The number decides the order.
  vi.setSystemTime(new Date("2026-03-01T09:00:00Z"));
  const second = await receive(taras, flour.id, 2);

  const response = await api.get(`/products/${flour.id}/movements`);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    movements: [
      {
        documentId: second.id,
        type: "receipt",
        quantity: 2,
        recordedAt: "2026-03-01T09:00:00.000Z",
        employee: "taras",
        note: null,
      },
      {
        documentId: first.id,
        type: "receipt",
        quantity: 1.5,
        recordedAt: "2026-03-01T10:00:00.000Z",
        employee: "olena",
        note: "Invoice 17",
      },
    ],
    nextBefore: null,
  });
});

test("the history has pages of 50 movements that a new movement does not shift", async () => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");
  const path = `/products/${flour.id}/movements`;
  const getQuantities = (body: { movements: { quantity: number }[] }) =>
    body.movements.map((movement) => movement.quantity);
  // Quantities from 50 to 1 and so on: the newest movement has the highest one.
  const countDown = (from: number, to: number) =>
    Array.from({ length: from - to + 1 }, (_, i) => from - i);

  for (let quantity = 1; quantity <= 50; quantity++) {
    await receive(api, flour.id, quantity);
  }
  const onlyPage = await api.get(path);
  expect(getQuantities(onlyPage.body)).toEqual(countDown(50, 1));
  expect(onlyPage.body.nextBefore).toBeNull();

  await receive(api, flour.id, 51);
  const firstPage = await api.get(path);
  expect(getQuantities(firstPage.body)).toEqual(countDown(51, 2));
  expect(firstPage.body.nextBefore).toEqual(expect.any(Number));

  await receive(api, flour.id, 52);
  const lastPage = await api
    .get(path)
    .query({ before: firstPage.body.nextBefore });
  expect(lastPage.status).toBe(200);
  expect(getQuantities(lastPage.body)).toEqual([1]);
  expect(lastPage.body.nextBefore).toBeNull();
});

test("the history of a product without movements is an empty page", async () => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");

  const response = await api.get(`/products/${flour.id}/movements`);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ movements: [], nextBefore: null });
});

test.each(["999", "0", "abc", "99999999999999999999"])(
  "GET /products/%s/movements returns 404",
  async (id) => {
    const { api } = await setUp();
    await createProduct(api, "FLOUR");

    const response = await api.get(`/products/${id}/movements`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: expect.any(String) });
  },
);

test.each([
  "before=",
  "before=0",
  "before=-1",
  "before=1.5",
  "before=abc",
  "before=99999999999999999999",
  "before=1&before=2",
])("the history returns 400 for ?%s", async (query) => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");

  const response = await api.get(`/products/${flour.id}/movements?${query}`);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("the history and the receipts of a deactivated employee still show their username", async () => {
  const { db, api, logInAs } = await setUp();
  const taras = await logInAs("taras");
  const flour = await createProduct(api, "FLOUR");
  const receipt = await receive(taras, flour.id, 1);

  deactivateEmployee(db, "taras");

  const history = await api.get(`/products/${flour.id}/movements`);
  expect(history.body.movements[0].employee).toBe("taras");
  const opened = await api.get(`/receipts/${receipt.id}`);
  expect(opened.body).toEqual(receipt);
  expect(opened.body.employee).toBe("taras");
});

test("a product with movements cannot be deleted or get a new unit", async () => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");
  await receive(api, flour.id, 1.5);

  const deleted = await api.delete(`/products/${flour.id}`);
  const patched = await api
    .patch(`/products/${flour.id}`)
    .send({ name: "Sugar", unit: "g" });

  expect(deleted.status).toBe(409);
  expect(deleted.body).toEqual({ error: expect.any(String) });
  expect(patched.status).toBe(409);
  expect(patched.body).toEqual({ error: expect.any(String) });
  expect((await api.get(`/products/${flour.id}`)).body).toEqual({
    ...flour,
    stockLevel: 1.5,
  });
});

test("a product with movements can get a new name and SKU, which old receipts show", async () => {
  const { api } = await setUp();
  const flour = await createProduct(api, "FLOUR");
  const receipt = await receive(api, flour.id, 1.5);

  const response = await api
    .patch(`/products/${flour.id}`)
    .send({ name: "Rye flour", sku: "RYE", unit: "kg" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: flour.id,
    name: "Rye flour",
    sku: "RYE",
    unit: "kg",
    stockLevel: 1.5,
  });
  const opened = await api.get(`/receipts/${receipt.id}`);
  expect(opened.body.lines).toEqual([
    {
      productId: flour.id,
      sku: "RYE",
      name: "Rye flour",
      unit: "kg",
      quantity: 1.5,
    },
  ]);
});

test("GET /products/:id/movements returns 401 without a token", async () => {
  const { db } = await setUp();

  const response = await request(createApp(db)).get("/products/1/movements");

  expect(response.status).toBe(401);
  expect(response.headers["www-authenticate"]).toBe("Bearer");
});
