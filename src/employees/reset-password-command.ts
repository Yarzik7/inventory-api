import { runEmployeeCommand } from "./command.ts";
import { resetPassword } from "./operations.ts";

await runEmployeeCommand("employee:reset-password", async (db, username) => {
  const password = await resetPassword(db, username);
  return `New password (shown only once): ${password}`;
});
