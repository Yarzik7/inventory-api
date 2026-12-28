# Stock tracking

Status: ready-for-agent

## Problem Statement

Employees of the shop can log in to the API, but they cannot do anything with the inventory there. They have no shared record of which products the shop keeps, how much of each is in stock, how that quantity came about, and who recorded each change.

## Solution

The API keeps a list of products, each with a name, a SKU and a unit of measure. Employees record products coming into stock with receipts and products going out of stock with withdrawals. Both are documents with one or more lines.

The API shows the current stock level of every product and the history of movements of each product, including who recorded each movement and when. A withdrawal that would take more than is in stock is rejected as a whole, so a stock level is never negative.

## User Stories

### Products

1. As an employee, I want to create a product with a name, a SKU and a unit of measure, so that the shop can track its stock.
2. As an employee, I want a new product to start with a stock level of zero, so that its stock comes only from recorded receipts.
3. As an employee, I want to choose the unit of measure from a fixed list, so that the same unit is not written in several ways.
4. As an employee, I want the API to reject a SKU that is already taken, in any letter case, so that a SKU always identifies one product.
5. As an employee, I want two products to be allowed to have the same name, so that similar products can differ only by SKU.
6. As an employee, I want a clear error when the data of a product is invalid, so that I can correct it.
7. As an employee, I want to see one product with its stock level, so that I can check it quickly.
8. As an employee, I want to change the name or the SKU of a product at any time, so that I can correct a mistake or follow a rename.
9. As an employee, I want the history of a product to stay with it after its SKU changes, so that nothing is lost.
10. As an employee, I want to change the unit of measure of a product that has no movements, so that I can correct a mistake made when it was created.
11. As an employee, I want the API to refuse a new unit of measure for a product with movements, so that recorded quantities keep their meaning.
12. As an employee, I want to delete a product that has no movements, so that a product created by mistake does not stay in the list.
13. As an employee, I want the API to refuse to delete a product with movements, so that its history is never lost.

### Receipts

14. As an employee, I want to record a receipt with several lines, so that one delivery is one document.
15. As an employee, I want a receipt to increase the stock level of each product in it, so that the stock levels are current.
16. As an employee, I want to add a note to a receipt, so that I can keep details such as the number of the supplier's paper invoice.
17. As an employee, I want a receipt to be recorded either completely or not at all, so that I never have to find out which lines were saved.
18. As an employee, I want the API to reject a receipt that has the same product in two lines, so that an input mistake does not count twice.
19. As an employee, I want to open a receipt by its number, so that I can see everything that came in together.

### Withdrawals

20. As an employee, I want to record a withdrawal with several lines, so that products that leave together are one document.
21. As an employee, I want to use a withdrawal for any reason (a sale, damage, loss or the shop's own use), so that every decrease of stock is recorded in the same way.
22. As an employee, I want to add a note to a withdrawal, so that I can explain the reason.
23. As an employee, I want a withdrawal to decrease the stock level of each product in it, so that the stock levels are current.
24. As an employee, I want to withdraw the entire stock of a product, so that its stock level becomes zero.
25. As an employee, I want the API to reject a withdrawal of more than is in stock, so that a stock level is never negative.
26. As an employee, I want a rejected withdrawal to change nothing, so that I can correct it and send it again.
27. As an employee, I want the error to list every product that is short, with the requested and the available quantity, so that I can correct all lines at once.
28. As an employee, I want two simultaneous withdrawals never to take the same stock, so that the stock levels stay correct when several of us work at once.
29. As an employee, I want to open a withdrawal by its number, so that I can see everything that went out together.

### Quantities

30. As an employee, I want to use fractional quantities for kilograms, liters and meters, so that I can record goods sold by weight, volume or length.
31. As an employee, I want the API to reject a fractional quantity for pieces, grams and milliliters, so that impossible quantities are not recorded.
32. As an employee, I want fractional quantities to add up exactly, so that small errors never make a stock level wrong.
33. As an employee, I want the API to reject zero, negative and extremely large quantities, so that typing mistakes are caught.

### Stock levels and history

34. As an employee, I want to see all products with their current stock levels in one list, so that I know what the shop has.
35. As an employee, I want the list to include products with a stock level of zero, so that I can see what has run out.
36. As an employee, I want the list sorted by name, so that I can find a product easily.
37. As an employee, I want to see the movements of one product from the newest to the oldest, so that I can understand its stock level.
38. As an employee, I want each movement to show its type, quantity, time, note and document number, so that I can find the document behind it.
39. As an employee, I want each movement to show who recorded it, so that I know whom to ask.
40. As an employee, I want to read a long history page by page, so that the response stays small.
41. As an employee, I want movements recorded by an employee who was later deactivated to still show their username, so that the history stays complete.

### Corrections and access

42. As an employee, I want to correct a mistake with a new document in the opposite direction, so that the history shows both the mistake and the correction.
43. As an employee, I want recorded documents to be impossible to change or delete, so that I can trust the history.
44. As an employee, I want the server to set the author and the time of each document, so that nobody can record a movement for someone else or for another time.
45. As the shop owner, I want all stock endpoints to require a valid token, so that only employees can see and change the stock.

## Implementation Decisions

### Domain and architecture

- The terms are defined in `GLOSSARY.md`. ADR 0002 records that documents are immutable and that stock levels are computed from movements, not stored.
- There is one stock for the whole shop. All employees have the same rights.
- Two new modules follow the structure of the existing ones: one for products (including stock levels and history) and one for receipts and withdrawals. Receipts and withdrawals share their code, because they differ only in direction and in the stock check.
- The routers of both modules are added after the session check, so every endpoint requires a token.
- The session check now also gives the next handlers the id of the employee. The author of a document comes only from there, never from the request.
- No new dependencies are needed.

### Schema

- **Products**: id, name, SKU (unique), unit of measure. The id of a deleted product is never used again, so an old id cannot point to a different product.
- **Documents**: id, type (receipt or withdrawal), employee, time of recording, optional note. Both types are in one table and share one sequence of numbers. The id is the document number.
- **Document lines**: document, product, quantity. A product can occur only once in a document, and the database enforces this. A line is a movement. The lines need an index by product, because stock levels and history read them that way.
- Foreign keys connect documents to employees, and lines to documents and products.
- Quantities are stored as whole numbers of thousandths of the unit: 1.5 kg is 1500. They are always positive; the type of the document gives the direction.
- The change is one generated migration. It only adds tables.

### Validation

- **Name**: a required string of 1 to 200 characters after spaces around it are removed. It does not have to be unique.
- **SKU**: a required string of 1 to 64 characters: Latin letters, digits, `.`, `_`, `-` and `/`. It is stored in upper case. As with usernames, the format is checked before the case changes.
- **Unit of measure**: one of `pcs`, `kg`, `g`, `l`, `ml`, `m`.
- **Quantity**: a JSON number greater than 0 and at most 1,000,000. `kg`, `l` and `m` allow up to 3 decimal places; `pcs`, `g` and `ml` allow only whole numbers. A quantity with too many decimal places is rejected, not rounded.
- **Lines**: 1 to 100 lines, each with a different existing product.
- **Note**: an optional string of at most 500 characters after spaces around it are removed. A missing or empty note is returned as `null`.

### API contract

| Endpoint | Success | Result |
| --- | --- | --- |
| `POST /products` | 201 | The new product |
| `GET /products` | 200 | All products with their stock levels |
| `GET /products/:id` | 200 | One product |
| `PATCH /products/:id` | 200 | The changed product |
| `DELETE /products/:id` | 204 | No body |
| `GET /products/:id/movements` | 200 | One page of movements |
| `POST /receipts`, `POST /withdrawals` | 201 | The new document |
| `GET /receipts/:id`, `GET /withdrawals/:id` | 200 | One document |

- **Product**: `id`, `name`, `sku`, `unit`, `stockLevel`.
- **Product list**: `{"products": [...]}`, sorted by name without regard to letter case, also for Cyrillic letters, and then by SKU. The sorting built into SQLite ignores case only for Latin letters, so it is not enough. There is no search and no paging.
- **Changing a product**: the body has at least one of `name`, `sku` and `unit`; the other fields keep their values. Sending the current unit is not a change, so it is allowed for a product with movements.
- **Recording a document**: the body has `lines`, each with `productId` and `quantity`, and an optional `note`.
- **Document**: `id`, `recordedAt` (UTC), `employee` (the username), `note` and `lines`. Each line has `productId`, `sku`, `name`, `unit` and `quantity`. The name and the SKU are always the current ones, also in old documents.
- **Movement**: `documentId`, `type` (`receipt` or `withdrawal`), `quantity` (always positive), `recordedAt`, `employee` and `note`.
- **Paging of the history**: `{"movements": [...], "nextBefore": ...}` with up to 50 movements, from the highest document number to the lowest. `nextBefore` is `null` on the last page. Otherwise the client sends it as the `before` query parameter to get the next page. A new movement recorded between two requests does not shift the pages.
- A document is available only under its own type: a receipt number under `/withdrawals` returns 404.

### Errors

- All errors have the existing form `{"error": "..."}`, in English like the existing messages.
- **400**: invalid data, including an unknown product or a repeated product in the lines, and an invalid `before`.
- **401**: no valid token, as for all protected endpoints.
- **404**: the product or the document in the path does not exist, or its id is not a valid number.
- **409**: the data is valid but conflicts with the current state: a taken SKU, not enough stock, deleting a product with movements, or changing its unit.
- When there is not enough stock, the 409 response also has `shortages`: for each product that is short, `productId`, `sku`, `name`, `unit`, `requested` and `available`.

### Consistency

- Each document is recorded in one transaction. If one line is invalid, nothing is recorded.
- The transaction takes the write lock before it reads products and stock levels, as the employee operations already do. This prevents two withdrawals from taking the same stock.
- The checks before a product is deleted or gets a new unit run in the same transaction as the change, also with the write lock.

### Documentation

- `README.md` describes the new endpoints and no longer says that there are no business endpoints.

## Testing Decisions

- A good test checks what a client of the API can see: the status, the body and the effect on later requests. It does not check internal functions or the form in which data is stored.
- **One seam: the HTTP API.** The tests send requests to the complete app with a new, fully migrated in-memory database. This seam already exists and needs no new test infrastructure.
- Employees are created with the existing employee operation, because there is no endpoint for it. Products and documents are created through the API.
- Prior art: the tests of the sessions router, including tables of invalid bodies and a fake clock for exact times.
- Both new modules are tested through this seam. The most important cases are:
  - a withdrawal of the entire stock succeeds, and a withdrawal of slightly more fails;
  - a rejected document with several lines changes no stock level, and the error lists all products that are short;
  - fractional quantities add up exactly, for example 0.1 and 0.2 received and 0.3 withdrawn;
  - each movement shows the employee whose token was used, also after that employee is deactivated;
  - the history has the correct order and page boundaries;
  - a product with movements cannot be deleted or get a new unit, but its name and SKU can change;
  - the id of a deleted product is not used again;
  - every new endpoint returns 401 without a token.
- The tests do not prove protection from simultaneous withdrawals by separate processes, because the in-memory database has one connection. Code review must check that the write lock is taken before the read.

## Out of Scope

- Roles and different rights for employees
- Several warehouses or locations, and transfers between them
- Prices, costs, suppliers and customers
- A minimum stock level and a mark for reordering
- Changing, deleting or cancelling documents, and a separate type for corrections
- Dates in the past for documents
- A structured reason for a withdrawal; the note is used instead
- Protection from recording the same request twice
- A list of all documents
- Search, filters and paging for the product list
- Archiving products
- A record of who created, changed or deleted a product
- Units of measure that employees define, and conversion between units

## Further Notes

- If a client loses the connection and sends the same receipt again, the stock is counted twice. The history shows both receipts, and a withdrawal corrects the mistake. If clients start to repeat requests automatically, protection from this should be added first.
- A correction of a receipt is an ordinary withdrawal, so only its note tells it apart from a sale or a loss.
- If reading stock levels ever becomes slow, ADR 0002 is the decision to look at again.
