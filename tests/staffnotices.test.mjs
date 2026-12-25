// Notices for the Dean and the Registrar, and what is said after a credit is taken back or the AI gives no answer.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { failureMessage } from '../supabase/functions/_shared/torjudge.mjs';
const require = createRequire(import.meta.url);
const N = require('../shared/js/app/staffnotices.js');
const C = require('../shared/js/records/credits.js');
const G = require('../shared/js/records/gradefile.js');
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const wait = () => new Promise((r) => setTimeout(r, 15));

/* A stand-in for the notification table: it remembers the filters it was asked with. */
function client(rows) {
    const asked = [];
    return { asked, from: (table) => {
        const f = { table, eq: {} }; asked.push(f);
        const q = { select: () => q, order: () => q, limit: () => q, update: (v) => { f.update = v; return q; }, eq: (k, v) => { f.eq[k] = v; return q; },
            then: (ok) => { if (f.update) for (const r of rows) Object.assign(r, f.update); return Promise.resolve({ data: rows.map((r) => ({ ...r })), error: null }).then(ok); } };
        return q;
    } };
}

describe('the notices card', () => {
    test('shows own notices, safely, and marks only own ones as read', async () => {
        const db = client([{ id: 1, title: 'A subject was credited', message: '<b>x</b>', is_read: false, created_at: '2026-12-25T01:00:00Z' }]);
        const body = {}, note = {}, button = {};
        await N.mount({ supabase: db, userId: 'me', body, note, button }).first;
        assert.match(body.innerHTML, /A subject was credited/); assert.match(body.innerHTML, /&lt;b&gt;x/);
        assert.equal(note.textContent, '1 new'); assert.equal(button.hidden, false);
        await button.onclick();
        assert.equal(button.hidden, true); assert.equal(note.textContent, '');
        assert.ok(db.asked.every((a) => a.table === 'notification' && a.eq.user_id === 'me'));
    });
    test('both pages have the card and start it', () => {
        for (const p of ['department/departmentdashboard', 'registrar/registrardashboard']) {
            const html = src(`features/${p}.html`), js = src(`features/${p}.js`);
            for (const id of ['notices-body', 'notices-note', 'notices-read']) { assert.equal(html.split(`id="${id}"`).length, 2, id); assert.ok(js.includes(`$('${id}')`)); }
            assert.ok(html.indexOf('staffnotices.js') < html.indexOf(`${p.split('/')[1]}.js"`));
            assert.equal(js.split('mountNotices();').length, 3);      // signed in, and the preview
        }
    });
});

describe('taking a credit back', () => {
    const box = () => { const on = {}; return { innerHTML: '', addEventListener: (k, f) => { (on[k] ??= []).push(f); }, querySelector: () => null, contains: () => false, fire: (k, t) => { for (const f of on[k] ?? []) f({ target: t, preventDefault() {} }); } }; };
    const btn = (cr, id) => { const b = { dataset: { cr, id }, tagName: 'BUTTON', closest: () => b }; return b; };
    const revoke = async (seed) => {
        const api = C.memoryApi({ credits: [{ id: 7, subject_id: 1, old_code: 'IT 1', old_title: 'Intro', origin_name: 'X', credited_at: '2026-12-25T00:00:00Z', revoked_at: null }], ...seed });
        const b = box(); C.mount({ api, studentId: 's1', container: b, role: 'dept' }); await wait();
        b.fire('click', btn('revoke', '7')); await wait(); b.fire('click', btn('revoke-yes')); await wait();
        return { api, b };
    };
    test('says the year level does not go down, and offers to forget the match', async () => {
        const { api, b } = await revoke({ year: 2, pairs: [{ id: 3, old_code: 'IT 1', subject_id: 1 }] });
        assert.match(b.innerHTML, /The year level stays at 2/);
        assert.match(b.innerHTML, /data-cr="forget-yes"/);
        b.fire('click', btn('forget-yes')); await wait();
        assert.ok(api.state.log.includes('forget')); assert.doesNotMatch(b.innerHTML, /forget-yes/);
    });
    test('says neither when there is nothing to say', async () => {
        const { b } = await revoke({ year: 1 });
        assert.match(b.innerHTML, /The credit was taken back/); assert.doesNotMatch(b.innerHTML, /year level stays|forget-yes/);
    });
});

test('a grade for a credited subject has no year, and the upload page does not print one', () => {
    const ex = [{ student_id: 'a', subject_id: 5, taken_term: null, taken_year: null, grade_points: null, status: 'PASSED' }];
    const [r] = G.flagRepeats([{ change: 'new', student: { id: 'a' }, subject: { id: 5 } }], ex);
    assert.equal(r.repeat.year, null);
    const js = src('features/department/departmentdashboard.js');
    assert.match(js, /r\.repeat\.year == null \? 'Already credited'/);
    assert.match(js, /p\.year == null \? 'credited from another school or programme'/);
});

test('a used-up credit or a refused key is not blamed on the photo', () => {
    for (const status of [401, 402, 403]) assert.match(failureMessage({ status, busy: false }, 'busy'), /not about your photo/);
    assert.equal(failureMessage({ status: 503, busy: true }, 'busy'), 'busy');
    assert.match(failureMessage({ status: 400, busy: false }, 'busy'), /clearer photo/);
});
