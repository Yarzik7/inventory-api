# 02: Record receipts and show the history of a product

**What to build:** An employee can record a receipt with one or more lines and open it by its number. The stock level of each product in it goes up. The history of a product shows its movements, including who recorded each one and when. A product with movements can no longer be deleted or get a new unit of measure.

Endpoints: `POST /receipts`, `GET /receipts/:id`, `GET /products/:id/movements`. The spec has the exact validation rules, response fields and error codes.

The tables for documents and their lines are created here in the form that the spec describes for both receipts and withdrawals.

Spec: `docs/specs/stock-tracking.md`. See also ADR 0002 and `GLOSSARY.md`.

**Blocked by:** 01 (Manage products)

**Status:** ready-for-agent

## Acceptance criteria

Checked with requests:

- [ ] `POST /receipts` returns 201 with `id`, `recordedAt`, `employee`, `note` and `lines`. `GET /receipts/:id` returns the same document.
- [ ] `employee` is the username of the employee whose token was used. Values for the author or the time in the body have no effect.
- [ ] The stock levels in `GET /products` and `GET /products/:id` go up by the received quantities. Products without movements stay in the list with 0.
- [ ] `kg`, `l` and `m` accept up to 3 decimal places; `pcs`, `g` and `ml` accept only whole numbers. Too many decimal places return 400 and are not rounded.
- [ ] A quantity that is 0, negative, greater than 1,000,000 or not a number returns 400.
- [ ] Fractional quantities add up exactly: receipts of 0.1 and 0.2 give a stock level of 0.3.
- [ ] 400 is returned for no lines, more than 100 lines, an unknown product, the same product in two lines, and a note that is not a string or is longer than 500 characters.
- [ ] If one line is invalid, nothing is recorded, and no stock level changes.
- [ ] Spaces around the note are removed. A missing or empty note is returned as `null`.
- [ ] `GET /receipts/:id` returns 404 for an unknown id and for an id that is not a valid number.
- [ ] `GET /products/:id/movements` returns the movements from the highest document number to the lowest. Each has `documentId`, `type`, `quantity`, `recordedAt`, `employee` and `note`.
- [ ] A page of the history has up to 50 movements. `nextBefore` leads to the next page and is `null` on the last one, also when there are exactly 50 movements. A new movement between two requests does not shift the pages.
- [ ] The history returns 404 for an unknown product, 400 for an invalid `before`, and an empty page for a product without movements.
- [ ] After an employee is deactivated, their movements and documents still show their username.
- [ ] For a product with movements, `DELETE` and a change of the unit return 409 and change nothing. Its name and SKU can still change, and old documents show the new values. Sending the current unit is allowed.
- [ ] Each new endpoint returns 401 without a valid token.

Checked in other ways:

- [ ] Code review: a receipt is recorded in one transaction that takes the write lock before it reads the products. The same is true for deleting a product and changing its unit.
- [ ] The migration only adds tables and indexes, and it works on a database that already has products.

Documentation:

- [ ] The README describes the new endpoints, the rules for quantities and the new 409 responses for products.
