-- fork_dean_student_report.sql
--
-- STATUS: PENDING. NOT APPLIED to any live database. Do not run without the repository owner's approval.
--
-- WHY:             The Dean's student page has no student report. log_report_export (db/122) refuses 'student_report' from the Dean, so the
--                  buttons would export a student's record without leaving a line in the system logs.
-- CHANGES:         one condition in the function log_report_export: 'department_staff' is added to who may log a student_report.
--                  No table, column or policy.
-- EXISTING DATA:   none is touched
-- RISK:            low. It is also a decision: may the Dean export a student's record?
-- NEEDED BY:       the student report on the Dean's student page (not built in yet: see docs/HANDOFF.md, entry 7)
-- WRITTEN AGAINST: db/122, the only file that defines the function; last db/ number 169. Compare with the live function first.
-- TESTED:          NOT TESTED
-- TO UNDO:         fork_dean_student_report_rollback.sql (loses nothing: log lines already written stay)

begin;

-- SAFETY LOCK: stops the script here. Remove this block only after following db/pending/README.md.
do $lock$
begin
    raise exception 'This script is pending and has not been approved. Read db/pending/README.md first.';
end
$lock$;

create or replace function public.log_report_export(
    p_report text,
    p_format text,
    p_target text    default null,
    p_rows   integer default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_uid  uuid := auth.uid();
    v_role text;
begin
    if v_uid is null then
        raise exception 'Not signed in.' using errcode = '42501';
    end if;
    if p_format not in ('print', 'xlsx', 'csv', 'file') then
        raise exception 'Unknown report format.' using errcode = '22023';
    end if;

    -- the capacity the person is acting in
    if is_system_admin() then
        v_role := 'system_administrator';
    elsif current_department_staff_id() is not null then
        v_role := 'department_staff';
    elsif current_registrar_id() is not null then
        v_role := 'registrar_staff';
    elsif current_faculty_id() is not null then
        v_role := 'faculty_staff';
    else
        raise exception 'Only staff can export reports.' using errcode = '42501';
    end if;

    if not (
        (p_report = 'student_report' and v_role in ('faculty_staff', 'registrar_staff', 'department_staff')) or
        (p_report = 'program_report' and v_role in ('department_staff', 'registrar_staff')) or
        (p_report = 'analytics'      and v_role = 'department_staff') or
        (p_report in ('system_logs', 'backup') and v_role = 'system_administrator')
    ) then
        raise exception 'You cannot export this report.' using errcode = '42501';
    end if;

    insert into audit_log (actor_id, actor_role, action, table_name, record_id, new_values)
    values (v_uid, v_role, 'EXPORT_REPORT', 'report', left(p_target, 64),
            jsonb_strip_nulls(jsonb_build_object('report', p_report, 'format', p_format, 'rows', p_rows)));
end;
$function$;

commit;
