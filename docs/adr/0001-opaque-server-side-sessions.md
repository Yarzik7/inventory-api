# Opaque server-side sessions instead of JWT

Employees authenticate with a random opaque token sent as `Authorization: Bearer <token>`, and each session is a row in the database. We chose this over self-contained tokens such as JWT because logout, a password reset and the deactivation of an employee must cut off access immediately. The price is a database lookup on every authenticated request, which is cheap with a local SQLite file.

## Consequences

- The database stores only the SHA-256 hash of the token, so a leaked database does not expose usable tokens. A fast hash is enough because the token is 32 random bytes, not a password chosen by a person.
- A session ends 18 hours after login and is never extended, so an employee logs in again at least that often.
