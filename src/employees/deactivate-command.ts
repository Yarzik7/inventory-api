import { runEmployeeCommand } from "./command.ts";
import { deactivateEmployee } from "./operations.ts";

await runEmployeeCommand("employee:deactivate", (db, username) => {
  deactivateEmployee(db, username);
  return `The employee "${username.toLowerCase()}" is deactivated`;
});
