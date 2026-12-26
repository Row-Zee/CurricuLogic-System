// prospectusprogress.test.mjs
// The student's Prospectus & Progress page: one page for the curriculum and the record (it replaced My prospectus and Academic record).
//
//   node --test tests/prospectusprogress.test.mjs

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const js = read('features/student/studentdashboard.js');
const html = read('features/student/studentdashboard.html');
const grid = read('shared/js/curriculum/prospectusgrid.js');
const RecordGrades = createRequire(import.meta.url)('../shared/js/records/recordgrades.js');

function cut(src, start, end = '\n}\n') {
    const i = src.indexOf(start);
    assert.ok(i >= 0, 'not found: ' + start);
    return src.slice(i, src.indexOf(end, i) + end.length);
}
const plain = (v) => JSON.parse(JSON.stringify(v));

describe('what the record adds to the grid', () => {
    const other = { innerHTML: '' };
    const box = vm.createContext({ window: { CurriculogicRecordGrades: RecordGrades }, RECORDS: [], $: () => other });
    vm.runInContext([cut(js, 'const isCredited', ';\n'), cut(js, 'function termLabel('), cut(js, 'function escapeHtml('), cut(js, 'function statusClass('), cut(js, 'function statusLabel('),
        cut(js, 'const attemptWhen', ';\n'), cut(js, 'function attemptNotes('), cut(js, 'function withRecord('), cut(js, 'function renderOtherRecords(')].join('\n'), box);
    const failed = { subject_id: 1, status: 'FAILED', grade_points: 5, taken_year: 2024, taken_term: 1 };
    const passed = { subject_id: 1, status: 'PASSED', grade_points: 2.25, taken_year: 2025, taken_term: 1 };

    test('a failed subject passed later shows the passing grade and both attempts', () => {
        const map = box.withRecord(new Map([[1, { state: 'passed' }]]), [passed, failed], 2);
        assert.equal(map.get(1).grade, '2.25');
        assert.deepEqual(plain(map.page.notes.get(1)), [{ text: 'Failed 1st Sem · 2024', bad: true }, { text: 'Taken 1st Sem · 2025', bad: false }]);
        assert.equal(map.page.year, 2);
        assert.equal(map.showGrade, true);
    });
    test('a filled elective slot shows the grade and date of the subject that filled it', () => {
        const map = box.withRecord(new Map([[99, { state: 'passed', filledBy: { id: 1 } }]]), [passed], 1);
        assert.equal(map.get(99).grade, '2.25');
        assert.equal(map.page.notes.get(99).length, 1);
    });
    test('a student who is not assessed still sees what the record says', () => {
        const map = box.withRecord(new Map(), [failed, { subject_id: 2, status: 'PASSED', record_source: 'credited' }], 1);
        assert.equal(map.get(1).state, 'failed');
        assert.equal(map.get(2).credited, true);
        assert.equal(map.get(2).grade, 'CRD');
    });
    test('a subject with no row in the grid is listed under it, and everything is when the grid was not drawn', () => {
        box.RECORDS = [{ ...passed, subject_code: 'A1' }, { ...passed, subject_id: 7, subject_code: 'OLD7', subject_title: '<b>x' }];
        box.renderOtherRecords([{ id: 1 }]);
        assert.match(other.innerHTML, /OLD7/); assert.match(other.innerHTML, /&lt;b&gt;x/); assert.doesNotMatch(other.innerHTML, /A1/);
        box.renderOtherRecords(undefined);
        assert.match(other.innerHTML, /A1/);
        box.RECORDS = [];
        box.renderOtherRecords(undefined);
        assert.equal(other.innerHTML, '');
    });
});

describe('the filter chips', () => {
    const box = vm.createContext({ STATUS: null, FILTER: 'all', esc: String });
    vm.runInContext(cut(grid, 'const GROUPS = [', '\n];\n') + cut(grid, 'const groupOf', ';\n') + cut(grid, 'const groupAttr', ';\n').replace('const', 'var') + cut(grid, 'function noteLines(') + cut(grid, 'function filterChips('), box);
    const subjects = [{ id: 1, year_level: 1 }, { id: 2, year_level: 1 }, { id: 3, year_level: null }];

    test('staff pages, which pass no page options, get no chips, notes or extra attributes', () => {
        box.STATUS = new Map([[1, { state: 'passed' }]]);
        assert.equal(box.filterChips(subjects) + box.noteLines(1) + box.groupAttr({ id: 1 }), '');
    });
    test('only groups with subjects get a chip, and a filter with nothing left goes back to All', () => {
        box.STATUS = Object.assign(new Map([[1, { state: 'passed' }], [2, { state: 'eligible' }], [3, { state: 'eligible' }]]), { page: { year: 1 } });
        box.FILTER = 'retake';
        const out = box.filterChips(subjects);
        assert.match(out, /Can take <span class="rec-chip-n">1</);
        assert.doesNotMatch(out, /Retake/);
        assert.equal(box.FILTER, 'all');
    });
});

describe('one page instead of two', () => {
    test('the menu has one entry, and the old address still opens it', () => {
        assert.ok(!html.includes('#record"') && !html.includes('view-record'));
        assert.equal(html.split('Prospectus &amp; Progress</h1>').length, 2);
        const box = vm.createContext({ window: { location: { hash: '#record' } }, VIEWS: { dashboard: 1, prospectus: 1 } });
        vm.runInContext(cut(js, 'function currentView('), box);
        assert.equal(box.currentView(), 'prospectus');
    });
    test('the grade helper is loaded before the page', () => {
        assert.ok(html.indexOf('records/recordgrades.js') > 0 && html.indexOf('records/recordgrades.js') < html.indexOf('src="studentdashboard.js"'));
    });
    test('a changed grade alone redraws an open page', () => {
        assert.match(cut(js, 'const recordSignature', ']);\n'), /r\.grade_points/);
        assert.match(cut(js, 'async function probeStudentUpdates('), /record_source, grade, grade_points/);
    });
});
