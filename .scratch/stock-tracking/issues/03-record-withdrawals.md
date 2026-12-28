# 03: Record withdrawals without a negative stock level

**What to build:** An employee can record a withdrawal with one or more lines and open it by its number. The stock level of each product in it goes down. A withdrawal that takes more than is in stock is rejected as a whole, and the error lists every product that is short.

Endpoints: `POST /withdrawals`, `GET /withdrawals/:id`. A withdrawal has the same fields and validation rules as a receipt.

Spec: `docs/specs/stock-tracking.md`. See also ADR 0002 and `GLOSSARY.md`.

**Blocked by:** 02 (Record receipts and show the history of a product)

**Status:** ready-for-agent

## Acceptance criteria

Checked with requests:

- [ ] `POST /withdrawals` returns 201 with the same fields as a receipt. `GET /withdrawals/:id` returns the same document.
- [ ] The stock levels in `GET /products` and `GET /products/:id` go down by the withdrawn quantities.
- [ ] A withdrawal of the entire stock succeeds and leaves 0. A withdrawal of 0.001 more than is in stock returns 409.
- [ ] After receipts of 0.1 and 0.2, a withdrawal of 0.3 succeeds and leaves exactly 0.
- [ ] When there is not enough stock, the 409 response has `error` and `shortages`. The list has every product that is short, and only those, with `productId`, `sku`, `name`, `unit`, `requested` and `available`.
- [ ] A rejected withdrawal records nothing: no stock level and no history changes, also for the products that were not short.
- [ ] Invalid data returns 400 by the same rules as for receipts.
- [ ] The history of a product shows receipts and withdrawals together in the correct order. The quantity of a withdrawal is positive, and its `type` is `withdrawal`.
- [ ] Receipts and withdrawals share one sequence of numbers. The number of a receipt returns 404 under `/withdrawals/:id`, and the number of a withdrawal returns 404 under `/receipts/:id`.
- [ ] Each new endpoint returns 401 without a valid token.

Checked in other ways:

- [ ] Code review: the stock check and the recording are in one transaction that takes the write lock before it reads the stock levels. The tests cannot prove this, because the in-memory database has one connection.

Documentation:

- [ ] The README describes the new endpoints, the 409 response with `shortages`, and how to correct a mistake with a document in the opposite direction.
