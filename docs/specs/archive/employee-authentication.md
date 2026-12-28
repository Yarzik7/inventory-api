# Employee authentication

Status: done

## Problem Statement

Anyone who can reach the Inventory API can call it. Before the shop adds endpoints that read or change stock, the API must know which employee is calling and refuse everyone else. The owner also needs a way to give an employee access, replace a lost or stolen password, and take access away at once when somebody leaves.

## Solution

The owner creates employees with a local command, which prints a generated password once. An employee logs in with a username and that password and receives a random token. The employee sends the token with every request, and it works for 18 hours or until logout.

Everything except the health check and login requires a valid token, including endpoints added later. Two more local commands let the owner reset a password or deactivate an employee; both end all sessions of that employee immediately.

## User Stories

### Logging in

1. As an employee, I want to log in with my username and password, so that I can work with the inventory.
2. As an employee, I want to receive the token in the response body, so that I can use it from curl.
3. As an employee, I want to see when my session ends, so that I know when I must log in again.
4. As an employee, I want letter case in my username to be ignored, so that a capital letter does not stop me from logging in.
5. As an employee, I want a clear 400 response when my login request is malformed, so that I can tell a broken request from wrong credentials.
6. As an employee, I want a 401 response when my username or password is wrong, so that I know to check them.
7. As an employee, I want to log in from several terminals at once, so that a new session does not interrupt another one.

### Working in a session

8. As an employee, I want to send my token in the `Authorization: Bearer` header, so that I do not send my password with every request.
9. As an employee, I want my session to last 18 hours, so that I do not have to log in again during a shift.
10. As an employee, I want a 401 response when my token is missing, invalid or expired, so that I know to log in again.
11. As an employee, I want an unknown path to return 404 when I am authenticated, so that I can notice a mistyped URL.

### Logging out

12. As an employee, I want to log out, so that nobody can use my token afterwards.
13. As an employee, I want logout to end only the current session, so that my other terminals keep working.
14. As an employee, I want the token to stop working immediately after logout, so that a copied token is useless.

### Managing employees

15. As the shop owner, I want to create an employee with a local command, so that only a person with access to the server can grant access.
16. As the shop owner, I want the command to generate a strong password, so that nobody chooses a weak one.
17. As the shop owner, I want the password shown once and never stored in readable form, so that it cannot be looked up later.
18. As the shop owner, I want an error when a username is taken, so that I do not affect an existing employee.
19. As the shop owner, I want an error when a username has an invalid format, so that usernames stay consistent.
20. As the shop owner, I want to reset an employee's password, so that they can get back in after they forget it.
21. As the shop owner, I want a password reset to end all sessions of that employee, so that a stolen token stops working.
22. As the shop owner, I want to deactivate an employee, so that a person who has left loses access at once.
23. As the shop owner, I want a deactivated employee's record to be kept, so that future inventory history can still refer to them.
24. As the shop owner, I want an error when I reset the password of a deactivated employee, so that I do not think I restored their access.
25. As the shop owner, I want an error when a command names an unknown employee, so that I notice a typing mistake.

### Security and operation

26. As the shop owner, I want no public registration, so that a stranger cannot create their own access.
27. As the shop owner, I want login failures to look the same for unknown, wrong-password and deactivated cases, so that outsiders cannot discover usernames.
28. As the shop owner, I want a leaked database to contain no usable tokens or passwords, so that a leak does not give direct access.
29. As the shop owner, I want expired sessions to be removed, so that the database does not grow without limit.
30. As a developer, I want new endpoints to require authentication by default, so that forgetting to protect one does not expose it.
31. As a developer, I want an unknown path without a valid token to return 401, so that the API does not reveal which paths exist.
32. As an operator, I want `GET /health` to work without a token, so that I can check the server without credentials.

## Implementation Decisions

### Access

- Public: `GET /health` and `POST /login`. An authentication check stands in front of everything else, including unknown paths. A new endpoint is public only if it is deliberately placed before the check.
- The check happens before the request body is read, so a malformed body on a protected path without a valid token returns 401.
- There are no roles. All employees have the same rights.

### API contract

| Request | Success | Failure |
| --- | --- | --- |
| `POST /login` with `{"username","password"}` | 200 with `{"token","expiresAt"}` | 400 for a malformed body, 401 for wrong credentials |
| `POST /logout` | 204 without a body | 401 |

- `expiresAt` is ISO 8601 in UTC.
- Errors keep the existing `{"error":"..."}` format.
- Every 401 response has the header `WWW-Authenticate: Bearer`.
- A body is malformed when it is not valid JSON, or when either field is missing, empty or not a string. A username that is a string but breaks the format rules returns the ordinary 401.
- The shared error handler currently turns every error into 500. It must return 400 for invalid JSON. Unexpected errors still return 500 without details.
- Unknown username, wrong password and deactivated employee return the same 401 response. Login does the same password hashing work in all three cases so that the response time does not reveal which one it was.

### Sessions

- See ADR 0001 for why sessions are opaque and server-side.
- The token is 32 random bytes in a URL-safe text encoding. Only its SHA-256 hash is stored.
- A session ends exactly 18 hours after login and is never extended. At that moment the token is already invalid.
- An employee can have any number of sessions. Login does not end earlier ones.
- Logout deletes the current session.
- Each successful login deletes all expired sessions of all employees. There is no background job.
- Password hashing is asynchronous, and the employee commands run in a separate process. Therefore login must confirm, atomically with creating the session, that the employee is still active and the password hash has not changed. Otherwise a login in progress could survive a deactivation or a password reset.

### Passwords

- Argon2id, using the implementation built into Node.js, in its asynchronous form. No new dependency.
- Parameters: 19 MiB of memory (19456 KiB), 2 passes, parallelism 1, a random 16-byte salt per password.
- The parameters and the salt are stored together with the hash, so that the parameters can be raised later without breaking existing passwords.
- The minimum Node.js version rises from 24 to 24.7, where this function was added.
- Passwords are generated: 20 random characters from a cryptographically secure source.

### Employee operations

- One module has three operations: create, reset password, deactivate. Each takes the database and a username. Create and reset return the generated password.
- Three npm commands are thin wrappers: `employee:create`, `employee:reset-password` and `employee:deactivate`. They take the username as an argument, use the same database setting as the server, print the result, and exit with a non-zero code and a readable message on failure.
- A username has 3 to 32 characters: Latin letters, digits, `.`, `_` and `-`. It is stored in lower case and compared that way.
- Reset replaces the password hash and deletes all sessions of the employee in one transaction. It fails for a deactivated employee.
- Deactivate records the time and deletes all sessions of the employee in one transaction. It fails for an employee who is already deactivated. The username stays taken.

### Schema

- `employees`: `id`, `username` (unique), `password_hash`, `created_at`, `deactivated_at` (nullable).
- `sessions`: `token_hash` (primary key), `employee_id` (foreign key to `employees`), `expires_at`.
- These are the first tables of the project, so this needs its first migration.

### Documentation

- The README describes the endpoints, the authentication rule, the three commands with curl examples, and the new minimum Node.js version.
- The README states that login rate limiting is required before the API is deployed.

## Testing Decisions

- A good test checks behavior that a caller can see. It does not check internal calls or structure.
- **Main seam, existing: the HTTP API.** Tests send requests to the app with a migrated in-memory database, like the current health and error tests. They cover login, logout, all 400 and 401 cases, protection by default through an unknown path, concurrent sessions, and expiry at 18 hours with a fake clock.
- **Second seam, new: the employee operations.** Tests call an operation and check its effect through HTTP where possible: a created employee can log in, and an old token returns 401 after a reset or a deactivation. The same operations create employees for the other tests.
- **Exception: direct database checks** for two rules that HTTP cannot show: tokens and passwords are not stored in readable form, and login removes expired sessions.
- The existing test that expects 404 for an unknown path without a token changes to expect 401. A new test covers 404 with a valid token.
- Not tested automatically: the command wrappers, which are checked by hand, and equal login response time, because a timing test would be unstable.

## Out of Scope

- Cookies and CSRF protection.
- Public registration, invitations, and employee management through the API.
- Roles and permissions.
- Changing one's own password through the API.
- Reactivating an employee.
- Login rate limiting. It is required before deployment.
- Extending sessions, listing sessions, and logging out of all sessions through the API.
- User interface, deployment, and a change of the address the server listens on.

## Further Notes

- The server currently listens on all network interfaces, so it can be reachable from the local network if the firewall allows it. Generated passwords make guessing impractical, but they do not limit the load that repeated login attempts cause.
- The person who runs a create or reset command sees the employee's password.
- Terms follow `GLOSSARY.md`: Employee, Username, Session.
