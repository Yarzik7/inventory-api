# Inventory API

Inventory management API for a small shop. Employees can log in, but there are no business endpoints yet.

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

The server does not apply migrations. Run `npm run db:migrate` after you pull new ones.

## Employees

There is no public registration. Create an employee on the computer that has the database:

```sh
npm run employee:create -- olena
```

The command prints a generated password. It is shown only once, and the database stores only its hash.

A username has 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. Letter case does not matter. If the username is invalid or taken, the command prints an error and exits with a non-zero code.

## Settings

The settings are environment variables. To change them locally, copy `.env.example` to `.env`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite file. The folder is created if it is missing. |

The database runs in WAL mode, so recent changes can be in the `-wal` file next to the database. Do not back up a running database by copying only the main file.

## API

### `GET /health`

Checks that the server is running and can query the database.

| Status | Body |
| --- | --- |
| 200 | `{"status":"ok"}` |
| 503 | `{"status":"error"}` |

### `POST /login`

Starts a session and returns its token. The session ends 18 hours after login. No endpoint requires the token yet.

```sh
curl -X POST http://localhost:3000/login \
  -H "Content-Type: application/json" \
  -d '{"username":"olena","password":"<password>"}'
```

| Status | Body | When |
| --- | --- | --- |
| 200 | `{"token":"...","expiresAt":"2026-03-02T04:00:00.000Z"}` | The username and the password are correct. `expiresAt` is in UTC. |
| 400 | `{"error":"..."}` | The body is not valid JSON, or a field is missing, empty or not a string |
| 401 | `{"error":"Invalid username or password"}` | The username or the password is wrong |

**Before you deploy the API, add rate limiting to login.** Without it, anyone who can reach the API can load the server with login attempts.

### Errors

An unknown path returns 404 with `{"error":"Not found"}`. A request body that cannot be read returns a 4xx status with `{"error":"..."}`, for example 413 if it is too large. An unexpected error returns 500 with `{"error":"Internal server error"}`; the details are only in the server log.
