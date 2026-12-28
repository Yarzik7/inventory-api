# 01: Create an employee and log in

**What to build:** The shop owner runs a local command with a username and sees a generated password once. The employee sends that username and password to `POST /login` and receives a random token and the time when the session ends. The token does not open anything yet: ticket 02 adds the check.

Spec: `docs/specs/employee-authentication.md`. See also ADR 0001 and `GLOSSARY.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

## Acceptance criteria

Creating an employee:

- [ ] `npm run employee:create` with a username creates the employee and prints a generated password of 20 random characters once.
- [ ] A username has 3 to 32 characters: Latin letters, digits, `.`, `_`, `-`. It is stored in lower case.
- [ ] An invalid or taken username, in any letter case, gives a readable error and a non-zero exit code.
- [ ] The password is stored only as an Argon2id hash made with the implementation built into Node.js: 19456 KiB, 2 passes, parallelism 1, a random 16-byte salt. The parameters and the salt are stored with the hash. No dependency is added.
- [ ] The minimum Node.js version in the package manifest and the README is 24.7.

Checked with requests:

- [ ] `POST /login` with the correct username and password returns 200 with `token` and `expiresAt`. `expiresAt` is ISO 8601 in UTC, 18 hours after login.
- [ ] Login works with the username in a different letter case.
- [ ] A wrong password, an unknown username and a username that breaks the format rules return the same 401 response, with the header `WWW-Authenticate: Bearer`.
- [ ] A body that is not valid JSON, or in which a field is missing, empty or not a string, returns 400 in the format `{"error":"..."}`.
- [ ] An unexpected error still returns 500 without details.

Checked in other ways:

- [ ] A database check in a test shows that the token is stored only as its SHA-256 hash and the password only as its Argon2id hash.
- [ ] A database check in a test shows that a successful login deletes all expired sessions and keeps the active ones.
- [ ] Login does the same password hashing work for an unknown username as for a wrong password. This is checked by code review, not by a timing test.
- [ ] The command is checked by hand.

Documentation:

- [ ] The README describes the command and `POST /login` with a curl example.
- [ ] The README states that login rate limiting is required before the API is deployed.
