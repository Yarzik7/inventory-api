## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `Yarzik7/inventory-api`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

- After `implement`, leave the ticket open: it waits for the user's review. Do not commit before the review passes, even though the `implement` skill says to.
- Mark a ticket done only when the user says the review has passed. Then, in this order:
  1. Commit all uncommitted changes that belong to the ticket.
  2. For a GitHub issue, push the commits.
  3. Mark the ticket done; for a GitHub issue, close it.
- Write commit messages in English, in Conventional Commits format.
- Reference the ticket in each of its commits: the issue number for GitHub Issues (`Refs #12`), otherwise the ticket number and name (`01-register`). Use `Refs`, not `Closes` or `Fixes`: those close the issue automatically.

## Completed features

- Do not read the specs of completed features unless the user asks: files in `docs/specs/archive/` and closed spec issues. They can be out of date. Use the code, `README.md`, `GLOSSARY.md` and `docs/adr/` instead.
