-- fork_<name>.sql
--
-- STATUS: PENDING. NOT APPLIED to any live database. Do not run without the repository owner's approval.
--
-- WHY:             <the reason for the change>
-- CHANGES:         <tables, columns, functions and policies touched>
-- EXISTING DATA:   <what happens to rows already there, and what could be lost>
-- RISK:            <low / medium / high, and why>
-- NEEDED BY:       <the page or feature, and its switch>
-- WRITTEN AGAINST: <main commit and date, and the last db/ number at the time>
-- TESTED:          <where and how, or NOT TESTED>
-- TO UNDO:         fork_<name>_rollback.sql <and what undoing it loses>

begin;

-- SAFETY LOCK: stops the script here. Remove this block only after following db/pending/README.md.
do $lock$
begin
    raise exception 'This script is pending and has not been approved. Read db/pending/README.md first.';
end
$lock$;

-- <the change goes here>

commit;
