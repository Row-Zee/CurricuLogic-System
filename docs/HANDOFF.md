# Handoff: changes made on the Row-Zee fork

For the owner of `adriianne/CurricuLogic-System`, and for the Claude Code session helping with a merge.

| | |
|---|---|
| Fork and branch | `Row-Zee/CurricuLogic-System`, `dev-modifications` |
| Started from | `adriianne/CurricuLogic-System` `main` at `b1920c7` (18 Dec 2026) |
| Database scripts waiting | **1**, optional: `db/pending/fork_credit_pass_mark.sql` |
| Edge functions changed | **None** |
| Changes to how the app works | Subject credits (entry 2) |

Nothing here has been applied to the live database. Taking any of it is optional.

## What will change in the database

Everything the live database would gain, change or lose if the waiting work here is applied. The fork never applies
any of it. Merging or pushing the code does not apply it either: the repository owner runs each script by hand.

| Script or edge function | What will be modified | Effect on existing data | Can it be undone? | Status |
|---|---|---|---|---|
| `db/pending/fork_credit_pass_mark.sql` | One check inside the function `_credit_subject_core`: a credit's grade may be 1.00 to 3.00, no longer up to 5.00 | None. Credits already saved with a failing grade stay; the script only counts them | Yes, `fork_credit_pass_mark_rollback.sql`, nothing is lost | Waiting, not applied |

## Changes

Newest first. Each entry is marked **CODE ONLY** or **DATABASE**.

### 2. Subject credits: four fixes (25 Dec 2026): CODE ONLY, with one optional DATABASE script

- **What:**
  1. An open student page picks up a new, changed or revoked credit or grade by itself, within about a minute or on
     returning to the tab. Before, it needed a page reload. The year level is read again too, because a credit can raise it.
     An update that arrives during "Build your plan" is applied on leaving that page; before, it was dropped.
  2. A credited subject says "Credited" on the student's prospectus and academic record, and the prospectus has a
     progress bar with the same totals as the Profile page. No grade is shown to the student, as before.
  3. "Credit a subject" refuses a failing grade (3.01 to 5.00). The file upload already did.
  4. On the Dean's student page, the grades, progress, year level and locked subjects refresh after a credit or a revoke.
- **Files:** `features/student/studentdashboard.js`, `features/department/departmentdashboard.js`,
  `shared/js/curriculum/prospectusgrid.js`, `shared/js/records/credits.js`, `shared/css/dashboard.css`,
  `tests/creditrefresh.test.mjs` (new), `tests/credits.test.mjs`.
- **Tested:** the test suite; the real student page in a browser with a made-up sign-in and data; the script on a local
  PGlite database (refuses 3.01 to 5.00, accepts 1.00 to 3.00 and an empty grade, rollback restores the function exactly).
  **Not tested:** on a real Supabase project, or the Dean's page in a browser (its refresh has an automated test only).
- **Cost:** the student page's once-a-minute check makes two more small reads.
- **To bring in:** merge normally. The code works without the script.
- **To undo:** revert the commit.
- **Script:** `db/pending/fork_credit_pass_mark.sql`
- **What changes in the database:** see the table above.
- **If the code is merged but the script is not run:** the page refuses failing grades, but the database would still accept
  one sent to it directly.
- **If the script is run but the code is not merged:** the single-subject form shows the database's message instead of its own.
- **Switch:** none needed.

### 1. Handoff notes and a place for waiting database scripts (25 Dec 2026): CODE ONLY

- **What:** added `CLAUDE.md`, `docs/HANDOFF.md`, `db/pending/README.md` and `db/pending/TEMPLATE.sql`.
- **Why:** the two versions are developed separately, and Git does not warn about database effects.
- **Effect on the app:** none. The Vercel build does not publish these files.
- **To bring in:** merge normally. If you already have your own `CLAUDE.md`, keep yours and copy over the section
  "Before merging work from the Row-Zee fork".
- **To undo:** delete the four files.

## Recommendations

Not built. From a review of `b1920c7` on 25 Dec 2026.

### Subject credits

- **Read a transcript from a photo or PDF, then Approve or Reject each line.** The Gemini reader removed in `513ab55`
  (`analyze-tor`, `_shared/torjudge.mjs`) is a good start. It can use the project's existing `GEMINI_API_KEY` secret, so no
  new key is needed, but the edge function has to be deployed by the owner. Suggested: group lines as Can be credited,
  Please check and Cannot be credited; let fixed rules, not the AI, decide the pass mark, units and duplicates; accept several
  pages; read the units, which the old version ignored. **Question for the owner:** why was it removed? Transcripts hold
  personal data and would be sent to Google, so the school should agree first.
- **Other grading scales** (85, B+) are refused in a transcript file. They need a conversion rule from the school.
- **A wrong match is remembered.** Revoking a credit leaves its pair in `subject_equivalent`, which is then suggested for the
  next student. Offer "forget this match" when revoking.
- **Checking a file** asks about one line at a time, and a failed lookup looks like "no match" (`credits.js`, `bulk-check`).

### UI and UX, for later

- Dean's student page: the credits sit below three large cards, and the heading "Credited subjects" appears twice.
- The same card says credits are "added by the Registrar", but the Dean can add them too (db/163).
- Registrar's student list: the Transferee, Returnee and "Says: ..." tags stretch across the row.
- Names differ between roles: "Curriculum" (Registrar) and "Prospectus" (others); "Unit Load Request" could be clearer.
- Grade upload: long instructions; short steps with a "Learn more" would read faster.
- About 10 actions use the browser's own confirm and prompt boxes instead of the app's dialogs.
- Many buttons are under 32px tall, which is small for a phone.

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
