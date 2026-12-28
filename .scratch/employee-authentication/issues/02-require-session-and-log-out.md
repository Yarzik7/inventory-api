# 02: Require a session by default and log out

**What to build:** Everything except `GET /health` and `POST /login` requires a valid token, including unknown paths and endpoints added later. An employee sends the token as `Authorization: Bearer <token>`. It works for 18 hours after login or until `POST /logout`, which ends the current session immediately.

There are no business endpoints yet, so an unknown path stands in for a protected endpoint: 404 means that the token was accepted, 401 means that it was not.

Spec: `docs/specs/employee-authentication.md`. See also ADR 0001 and `GLOSSARY.md`.

**Blocked by:** 01 (Create an employee and log in)

**Status:** ready-for-agent

## Acceptance criteria

Checked with requests:

- [ ] `GET /health` works without a token. `POST /login` works without a token.
- [ ] An unknown path returns 401 without a token and 404 with a valid token.
- [ ] A missing header, a scheme other than Bearer, and an invalid token each return 401 in the format `{"error":"..."}` with the header `WWW-Authenticate: Bearer`.
- [ ] A request to a protected path with a malformed body and no valid token returns 401, not 400.
- [ ] `POST /logout` with a valid token returns 204 without a body. The same token then returns 401, also for a second logout.
- [ ] An employee can have several sessions at once. After logout from one, the token of another still works.

Checked in other ways:

- [ ] A test with a fake clock shows that the token works just before 18 hours after login and returns 401 at exactly 18 hours. Using the token does not extend the session.
- [ ] A new endpoint is protected without any extra step. It is public only if it is deliberately placed before the check.

Existing tests and documentation:

- [ ] The existing test that expects 404 for an unknown path without a token now expects 401. A new test covers 404 with a valid token.
- [ ] The README describes the authentication rule, the header, `POST /logout` with a curl example, and the changed response for unknown paths.
