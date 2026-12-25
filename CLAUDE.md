# Notes for Claude Code

CurricuLogic is an academic advising system: static pages plus a Supabase database. Start with `README.md`.

## Before merging work from the Row-Zee fork

This branch comes from a fork (`Row-Zee/CurricuLogic-System`, branch `dev-modifications`) of
`adriianne/CurricuLogic-System`. The two developers work separately, so the notes are kept in the repository.

1. Read `docs/HANDOFF.md`. It lists each change, how to bring it in, and any effect on the database.
2. Before merging, tell the person you are working with about every entry marked **DATABASE**, in plain words:
   what would change, what could be lost, and how to undo it. Git shows no conflict for these.
3. Merging never means a script in `db/pending/` should be run. Those are proposals. The repository owner decides
   whether and when to run each one.

## Working in this repository

- `shared/js/app/config.js` points at the **live** Supabase project. Saving anything while running the pages
  locally changes real data, whichever branch is checked out.
- Database scripts are run by hand; neither a merge nor the Vercel build runs them (`db/README.md`).
- Tests: `node --test tests/*.test.mjs`. On Windows, clone with `core.autocrlf=false`, or the edge-bundle tests fail.

## When working on the fork

- **Never write to the live database.** Do not run SQL on it, deploy edge functions to it, or save, upload or
  delete through the running app while it points at the live project. Write the change as a pending script and
  list it in `docs/HANDOFF.md` under "What will change in the database" instead.
- Record every change in `docs/HANDOFF.md` in the same commit.
- Put database scripts in `db/pending/`, following its README. Do not take a number in `db/`.
- Code that needs a pending script stays switched off by default and must work without it.
- Push only to the fork, never to `adriianne/CurricuLogic-System`.
