import { runEmployeeCommand } from "./command.ts";
import { createEmployee } from "./operations.ts";

await runEmployeeCommand("employee:create", async (db, username) => {
  const password = await createEmployee(db, username);
  return `Password (shown only once): ${password}`;
});
