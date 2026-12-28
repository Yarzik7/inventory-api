# Inventory API

Inventory management API for a small shop. Employees can log in and manage the products of the shop. Stock cannot be recorded yet, so the stock level of every product is 0.

Stack: TypeScript, Express, Drizzle ORM, SQLite.

## Getting started

You need Node.js 24.7 or later.

```sh
npm install
npm run db:migrate
npm run dev
```

Then open <http://localhost:3000/health>.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the server and restart it when the code changes |
| `npm run build` | Compile to `dist/` |
| `npm start` | Start the compiled server |
| `npm test` | Run the tests |
| `npm run typecheck` | Check the types |
| `npm run lint` | Check the lint rules and the formatting |
| `npm run format` | Fix the formatting and the safe lint problems |
| `npm run db:generate` | Create a migration from the changes in `src/db/schema.ts` |
| `npm run db:migrate` | Apply the pending migrations to the database |
| `npm run employee:create -- <username>` | Create an employee and print the generated password |
| `npm run employee:reset-password -- <username>` | Replace the password of an employee, end all their sessions and print the new password |
| `npm run employee:deactivate -- <username>` | Take away the access of an employee and end all their sessions |

The server does not apply migrations. Run `npm run db:migrate` after you pull new ones.

## Employees

There is no public registration. Create an employee on the computer that has the database:

```sh
npm run employee:create -- olena
```

The command prints a generated password. It is shown only once, and the database stores only its hash.

A username has 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. Letter case does not matter. If the username is invalid or taken, the command prints an error and exits with a non-zero code.

If a password is lost or stolen, replace it:

```sh
npm run employee:reset-password -- olena
```

The command prints a new generated password, also only once. The old password and all tokens of the employee stop working immediately.

When an employee leaves, take away their access:

```sh
npm run employee:deactivate -- olena
```

All tokens of the employee stop working immediately, and they cannot log in again. The record of the employee is kept, so the username stays taken. There is no command to undo a deactivation.

Both commands print an error and exit with a non-zero code if the employee does not exist or is already deactivated. You can run them while the server is running.

## Tickets and specs

The project is planned in Markdown files in this repository:

- Tickets: `.scratch/<feature>/issues/`, for example [employee authentication](.scratch/employee-authentication/issues/)
- Specs: `docs/specs/`. The specs of completed features are in [`docs/specs/archive/`](docs/specs/archive/).

## Settings

The settings are environment variables. To change them locally, copy `.env.example` to `.env`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite file. The folder is created if it is missing. |

The database runs in WAL mode, so recent changes can be in the `-wal` file next to the database. Do not back up a running database by copying only the main file.

## API

### Authentication

Everything except `GET /health` and `POST /login` requires a valid token, including unknown paths. Get a token from `POST /login` and send it in the `Authorization` header:

```
Authorization: Bearer <token>
```

A token works for 18 hours after login or until `POST /logout`. Its use does not extend the session. If the token is missing, invalid or expired, the response is 401 with `{"error":"A valid token is required"}`.

Every 401 response has the header `WWW-Authenticate: Bearer`.

In the code, a new endpoint is protected if `src/app.ts` adds it after `requireSession`. Put it before `requireSession` only if it must be public.

### `GET /health`

Checks that the server is running and can query the database.

| Status | Body |
| --- | --- |
| 200 | `{"status":"ok"}` |
| 503 | `{"status":"error"}` |

### `POST /login`

Starts a session and returns its token. The session ends 18 hours after login. An employee can have several sessions at once.

```sh
curl -X POST http://localhost:3000/login \
  -H "Content-Type: application/json" \
  -d '{"username":"olena","password":"<password>"}'
```

| Status | Body | When |
| --- | --- | --- |
| 200 | `{"token":"...","expiresAt":"2026-03-02T04:00:00.000Z"}` | The username and the password are correct. `expiresAt` is in UTC. |
| 400 | `{"error":"..."}` | The body is not valid JSON, or a field is missing, empty or not a string |
| 401 | `{"error":"Invalid username or password"}` | The username or the password is wrong, or the employee is deactivated |

**Before you deploy the API, add rate limiting to login.** Without it, anyone who can reach the API can load the server with login attempts.

### `POST /logout`

Ends the current session. Its token stops working immediately. Other sessions of the employee keep working.

```sh
curl -X POST http://localhost:3000/logout \
  -H "Authorization: Bearer <token>"
```

| Status | Body | When |
| --- | --- | --- |
| 204 | none | The session is ended |
| 401 | `{"error":"A valid token is required"}` | The token is missing, invalid or expired |

### Products

A product looks like this in all responses:

```json
{"id":1,"name":"Green tea","sku":"TEA-1","unit":"pcs","stockLevel":0}
```

| Field | Rules |
| --- | --- |
| `name` | 1 to 200 characters. Spaces around it are removed. Two products can have the same name. |
| `sku` | 1 to 64 characters: Latin letters, digits, `.`, `_`, `-` and `/`. It is unique, letter case does not matter, and it is returned in upper case. |
| `unit` | The unit of measure: `pcs`, `kg`, `g`, `l`, `ml` or `m` |
| `stockLevel` | Always 0 for now. A client cannot set it. |

The server ignores other fields in a request body.

| Endpoint | Success | Errors |
| --- | --- | --- |
| `POST /products` | 201 with the new product | 400, 409 |
| `GET /products` | 200 with `{"products":[...]}`, all products | |
| `GET /products/:id` | 200 with the product | 404 |
| `PATCH /products/:id` | 200 with the changed product | 400, 404, 409 |
| `DELETE /products/:id` | 204 without a body | 404 |

`POST` requires `name`, `sku` and `unit`. `PATCH` requires at least one of them and keeps the values of the others.

```sh
curl -X POST http://localhost:3000/products \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Green tea","sku":"TEA-1","unit":"pcs"}'
```

The list is sorted by name in the order of the Ukrainian alphabet, without regard to letter case, and then by SKU. Names in Cyrillic letters come before names in Latin letters.

The id of a deleted product is never used again.

| Status | When |
| --- | --- |
| 400 | The body is not valid JSON, or a field is missing or invalid. Nothing is changed. |
| 401 | The token is missing, invalid or expired |
| 404 | There is no product with this id, or the id is not a valid number |
| 409 | The SKU is already taken |

All these errors have the body `{"error":"..."}`.

### Errors

An unknown path returns 404 with `{"error":"Not found"}` if the token is valid, and 401 if it is not. A request body that cannot be read returns a 4xx status with `{"error":"..."}`, for example 413 if it is too large. An unexpected error returns 500 with `{"error":"Internal server error"}`; the details are only in the server log.
