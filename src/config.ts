export interface Config {
  port: number;
  databasePath: string;
}

/** Reads the settings. An empty variable counts as not set. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  return {
    port: parsePort(env.PORT || "3000"),
    databasePath: env.DATABASE_PATH || "./data/inventory.db",
  };
}

function parsePort(value: string): number {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error(
      `PORT must be a whole number from 1 to 65535, got "${value}"`,
    );
  }
  return port;
}
