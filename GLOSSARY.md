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
