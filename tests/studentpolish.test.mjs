// studentpolish.test.mjs
// The student portal's own style file, and the unit count that agrees with the Unit overload card.
//
//   node --test tests/studentpolish.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const js = read('features/student/studentdashboard.js');

test('student.css is loaded last by the student page, and by no staff page', () => {
    const sheets = [...read('features/student/studentdashboard.html').matchAll(/shared\/css\/([a-z-]+\.css)/g)].map(m => m[1]);
    assert.equal(sheets.at(-1), 'student.css');
    for (const p of ['faculty', 'department', 'registrar', 'admin']) assert.ok(!read(`features/${p}/${p}dashboard.html`).includes('student.css'), p);
});

test('a hidden note leaves no empty bar', () => assert.match(read('shared/css/student.css'), /\.page-note\[hidden\] \{ display: none; \}/));

test('the ordinary reason is the one the engine writes, and only that one is left out', () => {
    const line = /const reasonToShow = .*;/.exec(js)[0].replace('const', 'var');
    const box = vm.createContext({}); vm.runInContext(line, box);
    const ordinary = /'(On track[^']*)'/.exec(line)[1];
    assert.ok(read('shared/engine/engine.js').includes(`return '${ordinary}'`));
    assert.equal(box.reasonToShow(ordinary), '');
    assert.equal(box.reasonToShow('Retake.'), 'Retake.');
});

function count(selectedUnits) {
    const els = { 'req-count': { classList: { toggle() {} } }, 'req-meter': { style: {}, classList: { toggle() {} } }, 'req-submit': {}, 'req-msg': { classList: { toggle() {}, contains: () => false }, dataset: {} } };
    const list = selectedUnits.map((units, i) => ({ subject: { id: i, units } }));
    const box = vm.createContext({ $: (id) => els[id] ?? null, SELECTED_SUBJECT_IDS: new Set(list.map(e => e.subject.id)), pickerCandidates: () => list,
        RESULT: { availableUnits: 20, enrolledUnits: 6 }, unitLimits: () => ({ maxUnits: 26 }), OVERLOAD_UI: null, markScheduleClashes: () => 0, showMsg() {}, hideMsg() {}, clearMsg() {} });
    const i = js.indexOf('function updateRequestCount('); vm.runInContext(js.slice(i, js.indexOf('\n}\n', i) + 3), box);
    box.updateRequestCount();
    return [els['req-count'].textContent, els['req-meter'].style.width];
}
test('units being taken count toward the limit', () => {
    assert.equal(count([])[0], 'Nothing selected yet · 6 of 26 units used, 20 left');
    assert.deepEqual(count([3, 4]), ['2 subjects selected · 13 of 26 units used, 13 left', '50%']);
    assert.equal(count([20, 3])[0], '2 subjects selected · 29 of 26 units used, 3 over');
});
