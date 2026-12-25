-- fork_credit_pass_mark.sql
--
-- STATUS: PENDING. NOT APPLIED to any live database. Do not run without the repository owner's approval.
--
-- WHY:             a subject could be credited with a failing grade (3.01 to 5.00) and would then count as passed.
-- CHANGES:         one check inside public._credit_subject_core: the grade limit goes from 5.00 to 3.00. No table changes.
-- EXISTING DATA:   no row is changed or deleted. Credits already saved with a failing grade stay; the script only counts them.
--                  To list them: select * from public.subject_credit where grade_number > 3 and revoked_at is null;
-- RISK:            low. It affects new credits only, by the Registrar, the Dean and the file upload.
-- NEEDED BY:       nothing. The page already refuses these grades (shared/js/records/credits.js); this closes the way around it.
-- WRITTEN AGAINST: main b1920c7 (18 Dec 2026), last db/ number 169.
-- TESTED:          see docs/HANDOFF.md, entry 2.
-- TO UNDO:         fork_credit_pass_mark_rollback.sql (failing grades are accepted again; no data is lost).
--
-- The function is edited in place from its live text, like db/163; the script stops if the line it expects is not there.

begin;

-- SAFETY LOCK: stops the script here. Remove this block only after following db/pending/README.md.
do $lock$
begin
    raise exception 'This script is pending and has not been approved. Read db/pending/README.md first.';
end
$lock$;

do $patch$
declare
    fn oid; d text; before text; n integer;
begin
    select p.oid into strict fn from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = '_credit_subject_core';
    before := pg_get_functiondef(fn);
    d := replace(before,
        'p_number < 1 or p_number > 5) then raise exception ''The number must be between 1.00 and 5.00.''',
        'p_number < 1 or p_number > 3) then raise exception ''A credit needs a passing grade, 1.00 to 3.00.''');
    if d = before then
        raise exception 'fork_credit_pass_mark: _credit_subject_core does not look as expected; nothing changed';
    end if;
    execute d;

    select count(*) into n from public.subject_credit where grade_number > 3 and revoked_at is null;
    raise notice 'Credits already saved with a failing grade, left as they are: %', n;
end
$patch$;

commit;
