// creditrefresh.test.mjs
// A credit reaches the screens that are already open: the student's prospectus and record, and the Dean's student page.
// The page's own functions are taken out of the page and run against a small stand-in for the database.
//
//   node --test tests/creditrefresh.test.mjs

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const student = read('features/student/studentdashboard.js');
const dean = read('features/department/departmentdashboard.js');
const grid = read('shared/js/curriculum/prospectusgrid.js');

/* One top-level function (or const) out of a page. */
function cut(src, start, end = '\n}\n') {
    const i = src.indexOf(start);
    assert.ok(i >= 0, 'not found: ' + start);
    return src.slice(i, src.indexOf(end, i) + end.length);
}

const taken = { id: 1, subject_id: 10, status: 'PASSED', record_source: 'taken', grade: '1.50', units: 3 };
const credit = { id: 2, subject_id: 20, status: 'PASSED', record_source: 'credited', grade: 'CRD', units: 3 };
const result = (ids) => ({ completed: ids.map(id => ({ id })), inProgress: [], eligible: [], locked: [], facts: { unitsEarned: ids.length * 3 }, totalUnits: 160 });

describe('the status map tells a credit from a passed subject', () => {
    const box = vm.createContext({ SUBJECT_LOCKS: { locked: new Map() }, requestChipFor: () => null });
    vm.runInContext(cut(student, 'const isCredited', ';\n') + cut(student, 'function statusMap('), box);

    test('credited, still counted as passed, with the totals of the Profile page', () => {
        const map = box.statusMap(result([10, 20]), [taken, credit]);
        assert.equal(map.get(10).credited, undefined);
        assert.equal(map.get(20).state, 'passed');
        assert.equal(map.get(20).credited, true);
        assert.match(map.get(20).detail, /another school or programme/);
        assert.deepEqual({ ...map.progress }, { earned: 6, total: 160, credited: 3 });
    });
    test('an elective slot filled by a credited subject is labelled too', () => {
        const r = result([]); r.completed = [{ id: 99, filledBy: { id: 20, code: 'EL 1', title: 'Elective' } }];
        assert.equal(box.statusMap(r, [credit]).get(99).credited, true);
    });
});

describe('the grid', () => {
    const box = vm.createContext({ STATUS: null, esc: String });
    vm.runInContext(cut(grid, 'const CHIP = {', '\n};\n').replace('const CHIP', 'var CHIP') + cut(grid, 'function statusCell(') + cut(grid, 'function progressLine('), box);

    test('shows Credited, and Passed for the rest', () => {
        box.STATUS = new Map([[1, { state: 'passed', credited: true }], [2, { state: 'passed' }]]);
        assert.match(box.statusCell({ id: 1 }), />Credited</);
        assert.match(box.statusCell({ id: 2 }), />Passed</);
    });
    test('the bar uses the student totals, and stays hidden when there are none', () => {
        assert.equal(box.progressLine([{ id: 1, term: 1, units: 3 }]), '');
        box.STATUS.progress = { earned: 40, total: 160, credited: 6 };
        const html = box.progressLine([{ id: 1, term: 1, units: 3 }]);
        assert.match(html, /<strong>40<\/strong> of 160 units passed · 6 credited/);
        assert.match(html, /25%/);
    });
    test('the staff bar is worked out from the grid as before', () => {
        delete box.STATUS.progress; box.STATUS.showGrade = true;
        assert.match(box.progressLine([{ id: 1, term: 1, units: 3 }, { id: 3, term: 1, units: 3 }]), /<strong>3<\/strong> of 6 units passed<\/span>/);
    });
});

describe('an open student page picks up a credit', () => {
    function page({ view = 'dashboard', loads = true } = {}) {
        const calls = [];
        const log = (name) => () => { calls.push(name); };
        const box = vm.createContext({
            calls, view, db: [taken], loads, console,
            RECORDS: [taken], RESULT: null, ASSESSED_SIG: null, prospectusLoaded: true, STUDENT_ROW_ID: 's', STUDENT: { year_level: 1, record_verified: true, prospectus_id: 5 },
            document: { querySelector: () => null }, $: () => ({}), currentView: () => box.view,
            supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { year_level: 2, record_verified: true, prospectus_id: 5 }, error: null }) }) }) }) },
            loadRecords: async () => { if (!box.loads) return false; box.RECORDS = box.db; return true; },
            runAssessment: async () => { calls.push('assess'); return {}; },
            renderNotice: log('notice'), renderStats: log('stats'), renderEligibility: log('eligibility'), renderProfileProgress: log('profile'),
            loadProspectus: async () => { calls.push('prospectus'); }, loadDashboardRequestSummary: async () => {}, loadNotifications: async () => {}, loadRequestHistory: async () => {},
        });
        vm.runInContext(cut(student, 'const recordSignature', ']);\n') + cut(student, 'async function refreshAcademicRecord(')
            + 'var MISSED_UPDATE = false;\n' + cut(student, 'async function applyStudentUpdates('), box);
        return box;
    }

    test('it assesses again, takes the new year level, and draws the prospectus if it is showing', async () => {
        const p = page({ view: 'prospectus' }); p.db = [taken, credit];
        await p.applyStudentUpdates();
        assert.deepEqual([...p.calls], ['assess', 'notice', 'stats', 'eligibility', 'profile', 'prospectus']);
        assert.equal(p.STUDENT.year_level, 2);
    });
    test('elsewhere the prospectus is only marked to be drawn at the next visit', async () => {
        const p = page(); p.db = [taken, credit];
        await p.applyStudentUpdates();
        assert.ok(!p.calls.includes('prospectus'));
        assert.equal(p.prospectusLoaded, false);
    });
    test('a second update with no new grade does not assess again', async () => {
        const p = page(); await p.applyStudentUpdates(); p.calls.length = 0; await p.applyStudentUpdates();
        assert.deepEqual([...p.calls], []);
    });
    test('a plan being built is left alone, and the update is kept for later', async () => {
        const p = page({ view: 'plan' }); p.db = [taken, credit];
        await p.applyStudentUpdates();
        assert.equal(p.calls.length, 0); assert.equal(p.MISSED_UPDATE, true);
        p.view = 'prospectus'; await p.applyStudentUpdates();
        assert.ok(p.calls.includes('prospectus')); assert.equal(p.MISSED_UPDATE, false);
    });
    test('a record that could not be read is an error, so the next check tries again', async () => {
        await assert.rejects(page({ loads: false }).applyStudentUpdates(), /not read/);
    });
    test('the check asks about the record and the year level', () => {
        const probe = cut(student, 'async function probeStudentUpdates(');
        assert.match(probe, /from\('academic_record'\)/);
        assert.match(probe, /recs\.error \|\| me\.error/);
    });
});

describe("the Dean's student page", () => {
    test('after a credit the grades, progress, year level and locked subjects are read again', async () => {
        const calls = []; let opts;
        const log = (n) => () => { calls.push(n); };
        const box = vm.createContext({
            DETAIL_SEQ: 1, PREVIEW: false, supabase: {}, $: () => ({ appendChild() {} }), document: { createElement: () => ({}) },
            window: { CurriculogicCredits: { supabaseApi: () => ({}), mount: (o) => { opts = o; } } },
            fetchStudentById: async () => ({ id: 's', year_level: 2 }), renderStudentHero: (s) => { calls.push('hero' + s.year_level); }, paintDetailPhoto: log('photo'),
            loadStudentRecord: async () => { calls.push('record'); return []; }, renderStudentProgress: log('progress'),
            loadStudentUnlocks: log('unlocks'), loadStudentFullSections: log('sections'), mountYearCard: log('year'),
        });
        vm.runInContext(cut(dean, 'function mountCreditList('), box);
        box.mountCreditList({ id: 's' }, 1);
        await opts.onChange(); await new Promise(r => setTimeout(r, 1));
        assert.deepEqual(calls.sort(), ['hero2', 'photo', 'progress', 'record', 'sections', 'unlocks', 'year']);
        calls.length = 0; box.DETAIL_SEQ = 2; await opts.onChange();
        assert.equal(calls.length, 0);      // another student is open now
    });
});

describe('the waiting database script (db/pending/fork_credit_pass_mark.sql)', () => {
    const sql = read('db/pending/fork_credit_pass_mark.sql'); const undo = read('db/pending/fork_credit_pass_mark_rollback.sql');
    test('it is marked as not applied and locked', () => {
        assert.match(sql, /STATUS: PENDING\. NOT APPLIED/);
        assert.ok(sql.indexOf('$lock$') < sql.indexOf('$patch$'));
    });
    test('it looks for the line db/152 wrote, and the rollback puts it back', () => {
        const line = "p_number < 1 or p_number > 5) then raise exception 'The number must be between 1.00 and 5.00.'";
        assert.ok(read('db/152_credit_many.sql').includes(line));
        for (const s of [sql, undo]) assert.ok(s.includes(line.replaceAll("'", "''")));
    });
});
