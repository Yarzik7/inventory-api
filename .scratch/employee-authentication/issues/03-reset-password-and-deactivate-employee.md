# 03: Reset a password and deactivate an employee

**What to build:** The shop owner can replace a lost or stolen password with one local command and take away the access of an employee who has left with another. Both end all sessions of that employee immediately, so an old token stops working at once. The record of a deactivated employee is kept.

Spec: `docs/specs/archive/employee-authentication.md`. See also ADR 0001 and `GLOSSARY.md`.

**Blocked by:** 02 (Require a session by default and log out). The commands need only the tables from 01, but the main result, 401 for an old token, can be seen only after 02.

**Status:** done

## Acceptance criteria

Checked with requests, where an unknown path stands in for a protected endpoint:

- [x] After `npm run employee:reset-password`, every old token of the employee returns 401, login with the old password returns 401, and login with the new password returns 200.
- [x] After `npm run employee:deactivate`, every token of the employee returns 401, and login with the correct password returns the same 401 response as a wrong password.
- [x] Both commands leave the sessions of other employees working.

Commands:

- [x] Reset prints a new generated password of 20 random characters once.
- [x] Both commands accept the username in any letter case.
- [x] An unknown username gives a readable error and a non-zero exit code in both commands.
- [x] Reset fails for a deactivated employee and changes nothing.
- [x] Deactivate fails for an employee who is already deactivated and keeps the original deactivation time.
- [x] The username of a deactivated employee stays taken.
- [x] The commands are checked by hand.

Checked in other ways:

- [x] Each operation changes the employee and deletes their sessions in one transaction.
- [x] A login that is in progress during a reset or a deactivation does not create a session. A test runs each operation in the middle of a login and expects 401.
- [x] Login does the same password hashing work for a deactivated employee as for a wrong password. This is checked by code review, not by a timing test.
- [x] The deactivation time is added in a new migration that keeps existing employees.

Documentation:

- [x] The README describes both commands.
