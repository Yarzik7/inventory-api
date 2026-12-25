import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";

function start(): void {
  const config = loadConfig(process.env);
  const db = openDatabase(config.databasePath);

  const server = createApp(db).listen(config.port, (error) => {
    if (error) {
      fail(error);
    }
    console.log(`Listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => db.$client.close());
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

function fail(error: unknown): never {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Cannot start the server: ${reason}`);
  process.exit(1);
}

try {
  start();
} catch (error) {
  fail(error);
}
