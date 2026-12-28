# Stock levels computed from immutable movements

Receipts and withdrawals are never changed or deleted after they are recorded, and the stock level of a product is not stored: it is the sum of the product's movements. We chose this over a stock level column on the product, which is faster to read and lets the database itself reject a negative value, because a stored level can drift away from the history after a bug. The price is that each read of a stock level adds up movements, which is cheap for a small shop with a local SQLite file.

## Consequences

- A mistake is corrected by a new document in the opposite direction, so the history shows both the mistake and the correction, and who recorded each.
- The database cannot enforce that a stock level is never negative. The code must check the stock levels and record the withdrawal in one transaction that takes the write lock before the check. Otherwise two simultaneous withdrawals could take the same stock.
- A product with movements cannot be deleted, and its unit of measure cannot change, because both would break the meaning of its history.
