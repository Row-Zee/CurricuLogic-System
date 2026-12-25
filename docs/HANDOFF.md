# Handoff: changes made on the Row-Zee fork

For the owner of `adriianne/CurricuLogic-System`, and for the Claude Code session helping with a merge.

| | |
|---|---|
| Fork and branch | `Row-Zee/CurricuLogic-System`, `dev-modifications` |
| Started from | `adriianne/CurricuLogic-System` `main` at `b1920c7` (18 Dec 2026) |
| Database scripts waiting | **None** |
| Edge functions changed | **None** |
| Changes to how the app works | **None yet** |

Nothing here has been applied to the live database. Taking any of it is optional.

## What will change in the database

Everything the live database would gain, change or lose if the waiting work here is applied. The fork never applies
any of it. Merging or pushing the code does not apply it either: the repository owner runs each script by hand.

| Script or edge function | What will be modified | Effect on existing data | Can it be undone? | Status |
|---|---|---|---|---|
| None yet | | | | |

## Changes

Newest first. Each entry is marked **CODE ONLY** or **DATABASE**.

### 1. Handoff notes and a place for waiting database scripts (25 Dec 2026): CODE ONLY

- **What:** added `CLAUDE.md`, `docs/HANDOFF.md`, `db/pending/README.md` and `db/pending/TEMPLATE.sql`.
- **Why:** the two versions are developed separately, and Git does not warn about database effects.
- **Effect on the app:** none. The Vercel build does not publish these files.
- **To bring in:** merge normally. If you already have your own `CLAUDE.md`, keep yours and copy over the section
  "Before merging work from the Row-Zee fork".
- **To undo:** delete the four files.

## Recommendations

None yet.

## How to look at this version and bring it in

Your `main` is not changed by the first two steps.

1. Get a copy of the branch:
   ```
   git remote add rowzee https://github.com/Row-Zee/CurricuLogic-System
   git fetch rowzee
   git diff main...rowzee/dev-modifications
   ```
2. Try the merge on a separate branch and run the tests:
   ```
   git switch -c try-rowzee main
   git merge rowzee/dev-modifications
   node --test tests/*.test.mjs
   ```
3. For each **DATABASE** entry you want, follow `db/pending/README.md`. Run the script first, then switch the feature on.
4. When you are satisfied, merge `try-rowzee` into `main`. To take only some changes, use `git cherry-pick <commit>`.

If `main` is connected to Vercel, pushing it may publish the site straight away, so finish step 3 before pushing.

## Template for a new entry

```
### N. Title (date): CODE ONLY or DATABASE

- **What:**
- **Why:**
- **Files:**
- **Tested:** what was checked, and what was not
- **To bring in:**
- **To undo:**

DATABASE entries also need a row in "What will change in the database", and:
- **Script:** db/pending/fork_<name>.sql
- **What changes in the database:** tables, columns, functions, policies
- **Effect on existing data:** what is changed or could be lost
- **If the code is merged but the script is not run:**
- **If the script is run but the code is not merged:**
- **Switch:** where the feature is turned on (off by default)
```
