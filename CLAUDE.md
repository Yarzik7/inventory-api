## Agent skills

### Issue tracker

Tickets are Markdown files in `.scratch/<feature>/issues/`, and specs are in `docs/specs/`. Do not use GitHub Issues. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

- After `implement`, leave the ticket open: it waits for the user's review. Do not commit before the review passes, even though the `implement` skill says to.
- Mark a ticket done only when the user says the review has passed. Then, in this order:
  1. Commit all uncommitted changes that belong to the ticket.
  2. Set the status in the ticket's Markdown file to `done` and commit this change.
  3. Push the commits.
- Write commit messages in English, in Conventional Commits format.
- Reference the ticket in each of its commits: `Refs` with the ticket number and name (`Refs 01-register`).

## Completed features

- Do not read the specs of completed features unless the user asks: the files in `docs/specs/archive/`. They can be out of date. Use the code, `README.md`, `GLOSSARY.md` and `docs/adr/` instead.
- Keep the feature folder `.scratch/<feature>/`. Do not delete or move it: it is checked when the project is reviewed.
