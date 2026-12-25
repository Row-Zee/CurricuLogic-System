# db/pending/: proposed database scripts, NOT applied

Scripts here come from the Row-Zee fork. **None has been run on the live database, and merging does not run them.**
The repository owner decides whether to use each one. `docs/HANDOFF.md` lists the ones waiting; `TEMPLATE.sql` is only a pattern.

## Rules for a script here

- Name it `fork_<name>.sql`, with `fork_<name>_rollback.sql` beside it. No number: the numbers in `db/` belong to
  the repository owner, and taking one here could clash.
- Fill in the whole header from `TEMPLATE.sql`, and say honestly whether it was tested.
- Keep the safety lock. It stops the script with an error until someone removes it on purpose.
- Add a **DATABASE** entry to `docs/HANDOFF.md`.

## To apply one (repository owner)

1. Read the script and its entry in `docs/HANDOFF.md`.
2. Check that the tables and functions it touches have not changed since the date in its header. A
   `create or replace function` would silently replace a newer version.
3. Try it on a separate Supabase project.
4. Back up the live data (`docs/BACKUP-RESTORE.md`).
5. Move the script and its rollback to `db/` under the next free number, remove the safety lock, and run it.
6. Update its STATUS line and `docs/HANDOFF.md`, refresh the schema snapshot (`db/README.md`), then switch the feature on.
