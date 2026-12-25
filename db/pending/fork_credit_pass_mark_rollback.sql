-- fork_credit_pass_mark_rollback.sql -- undoes fork_credit_pass_mark.sql: a credit may again carry a number up to 5.00.
-- STATUS: PENDING, like the script it undoes. Run it only if that script was applied.

begin;

do $patch$
declare
    fn oid; d text; before text;
begin
    select p.oid into strict fn from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = '_credit_subject_core';
    before := pg_get_functiondef(fn);
    d := replace(before,
        'p_number < 1 or p_number > 3) then raise exception ''A credit needs a passing grade, 1.00 to 3.00.''',
        'p_number < 1 or p_number > 5) then raise exception ''The number must be between 1.00 and 5.00.''');
    if d = before then
        raise exception 'fork_credit_pass_mark_rollback: the change is not there; nothing changed';
    end if;
    execute d;
end
$patch$;

commit;
