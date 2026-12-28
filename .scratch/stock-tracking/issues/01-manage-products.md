# 01: Manage products

**What to build:** An employee can create, list, view, change and delete products. A product has a name, a SKU and a unit of measure. Nothing can change stock yet, so the stock level of every product is 0, but it is already part of each product in the responses.

Endpoints: `POST /products`, `GET /products`, `GET /products/:id`, `PATCH /products/:id`, `DELETE /products/:id`. The spec has the exact validation rules, response fields and error codes.

Spec: `docs/specs/stock-tracking.md`. See also ADR 0002 and `GLOSSARY.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

Checked with requests:

- [ ] `POST /products` returns 201 with `id`, `name`, `sku`, `unit` and `stockLevel` 0.
- [ ] Spaces around the name are removed. A name that is missing, empty, not a string or longer than 200 characters returns 400. Two products can have the same name.
- [ ] The SKU is returned in upper case. A SKU that breaks the format rules returns 400, including letters that only turn into Latin ones when the case changes.
- [ ] A SKU that is already taken returns 409 in any letter case, both when a product is created and when it is changed.
- [ ] Only the units `pcs`, `kg`, `g`, `l`, `ml` and `m` are accepted. Any other value returns 400.
- [ ] `GET /products` returns `{"products": [...]}` sorted by name without regard to letter case, also for Cyrillic letters, and then by SKU.
- [ ] `GET /products/:id` returns one product.
- [ ] `PATCH /products/:id` changes only the fields that were sent. A body without any of `name`, `sku` and `unit` returns 400. An invalid field returns 400 and changes nothing.
- [ ] `DELETE /products/:id` returns 204 without a body, and the product is gone. Its id is not used for a new product, even if it was the highest one.
- [ ] `GET`, `PATCH` and `DELETE` return 404 for an unknown id and for an id that is not a valid number.
- [ ] Each new endpoint returns 401 without a valid token.

Documentation:

- [ ] The README describes the new endpoints and no longer says that there are no business endpoints.
