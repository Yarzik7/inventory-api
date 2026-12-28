# Inventory

Inventory management for a small shop: who works with the stock and what they do with it.

## Language

**Employee**:
A member of the shop's staff who is allowed to work with the inventory, in the warehouse or elsewhere in the shop. All employees have the same rights.
_Avoid_: User, account, worker, warehouse worker

**Username**:
The name that identifies an employee at login. It is unique, and letter case does not matter.
_Avoid_: Login (as a noun), email

**Session**:
A limited period of access that an employee gets by logging in. It ends at logout or 18 hours after login, whichever comes first, and an employee can have several at once.
_Avoid_: Login (as a noun), connection

**Product**:
A kind of goods that the shop keeps in stock, with a name, a SKU and a unit of measure.
_Avoid_: Item, article, goods

**SKU**:
The code that identifies a product. An employee assigns it, it is unique, and letter case does not matter.
_Avoid_: Article, article number, product code

**Unit of measure**:
The unit in which the quantity of a product is counted, such as pieces or kilograms. Each product has exactly one.

**Stock level**:
The quantity of a product that is in stock now. It is never negative.
_Avoid_: Balance, remainder

**Receipt**:
A document with one or more lines that records products coming into stock. Each line has a different product and its quantity. A receipt never changes after it is recorded.
_Avoid_: Invoice, delivery, arrival

**Withdrawal**:
A document with one or more lines that records products going out of stock for any reason: a sale, damage, loss or the shop's own use. Each line has a different product and its quantity. A withdrawal never changes after it is recorded.
_Avoid_: Write-off, issue, sale

**Shortage**:
A case where a withdrawal requests more of a product than its stock level. One shortage is enough to reject the whole withdrawal, so a shortage is never recorded.
_Avoid_: Deficit, lack, out of stock

**Movement**:
A change in the stock level of one product, made by one line of a receipt or a withdrawal. A mistake is corrected by a new movement in the opposite direction.
_Avoid_: Transaction, operation, adjustment
