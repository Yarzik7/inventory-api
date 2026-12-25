# Inventory API

Inventory management API for a small shop. This is the project skeleton: it has no tables and no business endpoints yet.

Stack: TypeScript, Express, Drizzle ORM, SQLite.

## Getting started

You need Node.js 24 or later.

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

The server does not apply migrations. Run `npm run db:migrate` after you pull new ones.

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

### Errors

An unknown path returns 404 with `{"error":"Not found"}`. An unexpected error returns 500 with `{"error":"Internal server error"}`; the details are only in the server log.
