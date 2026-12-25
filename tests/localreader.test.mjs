// The transcript reader of scripts/local-app.mjs that uses Windows instead of the AI: it must keep the rows right.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alike, cell, matchNames, readPages } from '../scripts/localreader/readrows.mjs';
import { WORDING } from '../scripts/localreader/windowsreader.mjs';

const word = (t, x, y) => ({ t, x, y, w: t.length * 16, h: 30 });
const row = (y, code, title, ...cells) => {
    let x = 400; const words = title.split(' ').map((t) => { const w = word(t, x, y); x += w.w + 12; return w; });
    return [[word(code.split(' ')[0], 100, y), word(code.split(' ')[1], 170, y)], words, ...cells.map(([t, at]) => [word(t, at, y)])];
};

describe('reading rows', () => {
    const page = { file: 1, page: 1, lines: [[word('Northfield', 500, 10), word('College', 700, 10)], [word('Grade', 1500, 60)], [word('Units', 1800, 60)],
        ...row(120, 'CS 112', 'Computer Programming 1', ['2.00', 1500], ['3', 1800]), ...row(180, 'CS 121', 'Computer Programming 2', ['5.00', 1500], ['3', 1800]),
        ...row(240, 'GE 9', 'Art Appreciation', ['3', 1800])] };
    test('a number that ends a title stays in it; a missing grade stays empty and unsure', () => {
        const r = readPages([page]);
        assert.equal(r.school, 'Northfield College');
        assert.deepEqual(r.lines.map((l) => [l.code, l.title, l.grade, l.units, l.clear]), [['CS 112', 'Computer Programming 1', '2.00', '3', true],
            ['CS 121', 'Computer Programming 2', '5.00', '3', true], ['GE 9', 'Art Appreciation', '', '3', false]]);
    });
    test('a tilted photo gives the same rows', () => {
        const tilted = { ...page, lines: page.lines.map((l) => l.map((w) => ({ ...w, y: Math.round(w.y + w.x * 0.05) }))) };
        assert.deepEqual(readPages([tilted]).lines.map((l) => l.title), readPages([page]).lines.map((l) => l.title));
    });
    test('digits read as letters are put right, but marked', () => { assert.deepEqual(cell('l.75'), { text: '1.75', sure: false }); assert.equal(cell('Ethics'), null); });
    test('names', () => {
        assert.ok(alike('Mathematics in the Modem World', 'Mathematics in the Modern World') > 0.75);
        assert.ok(alike('IT Fundamentals', 'Accounting for IT') < 0.5);
        assert.ok(alike('Introduction to Humanities', 'Introduction to Computing') < 0.5);
        assert.equal(matchNames([{ title: 'Crop Science' }], [{ code: 'A', title: 'Ethics' }])[0].counts_for, null);
    });
});

test('every sentence it changes on the scan screen is still there, once', () => {
    const page = readFileSync(new URL('../shared/js/records/torscan.js', import.meta.url), 'utf8');
    for (const [from] of WORDING) assert.equal(page.split(from).length, 2, from);
});
