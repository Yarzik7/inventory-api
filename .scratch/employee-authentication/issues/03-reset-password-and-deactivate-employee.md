# 03: Reset a password and deactivate an employee

**What to build:** The shop owner can replace a lost or stolen password with one local command and take away the access of an employee who has left with another. Both end all sessions of that employee immediately, so an old token stops working at once. The record of a deactivated employee is kept.

Spec: `docs/specs/employee-authentication.md`. See also ADR 0001 and `GLOSSARY.md`.

**Blocked by:** 02 (Require a session by default and log out). The commands need only the tables from 01, but the main result, 401 for an old token, can be seen only after 02.

**Status:** ready-for-agent

## Acceptance criteria

Checked with requests, where an unknown path stands in for a protected endpoint:

- [ ] After `npm run employee:reset-password`, every old token of the employee returns 401, login with the old password returns 401, and login with the new password returns 200.
- [ ] After `npm run employee:deactivate`, every token of the employee returns 401, and login with the correct password returns the same 401 response as a wrong password.
- [ ] Both commands leave the sessions of other employees working.

Commands:

- [ ] Reset prints a new generated password of 20 random characters once.
- [ ] Both commands accept the username in any letter case.
- [ ] An unknown username gives a readable error and a non-zero exit code in both commands.
- [ ] Reset fails for a deactivated employee and changes nothing.
- [ ] Deactivate fails for an employee who is already deactivated and keeps the original deactivation time.
- [ ] The username of a deactivated employee stays taken.
- [ ] The commands are checked by hand.

Checked in other ways:

- [ ] Each operation changes the employee and deletes their sessions in one transaction.
- [ ] A login that is in progress during a reset or a deactivation does not create a session. A test runs each operation in the middle of a login and expects 401.
- [ ] Login does the same password hashing work for a deactivated employee as for a wrong password. This is checked by code review, not by a timing test.
- [ ] The deactivation time is added in a new migration that keeps existing employees.

Documentation:

- [ ] The README describes both commands.
