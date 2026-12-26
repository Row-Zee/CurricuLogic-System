// onboarding-account.test.mjs
// The first-visit tour shows once: marked when it opens, in this browser and on the account.
//
//   node --test tests/onboarding-account.test.mjs

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const OB = createRequire(import.meta.url)('../shared/js/app/onboarding.js');

/* One account on a pretend server, and any number of browsers. */
function server({ fails = false } = {}) {
    const s = { meta: { full_name: 'kept' }, saves: 0, fails };
    s.client = { auth: {
        getUser: async () => (s.fails ? { data: null, error: new Error('offline') } : { data: { user: { user_metadata: { ...s.meta } } }, error: null }),
        updateUser: async ({ data }) => { if (s.fails) return { error: new Error('offline') }; s.saves++; Object.assign(s.meta, data); return { error: null }; },
    } };
    return s;
}
const node = () => ({ hidden: false, style: { setProperty() {} }, dataset: {}, classList: { toggle() {}, contains: () => false }, addEventListener() {}, setAttribute() {}, focus() {}, remove() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }), querySelector: () => node(), querySelectorAll: () => [] });
const browser = () => new Map();
async function visit(store, client, role = 'faculty') {
    let opened = 0;
    const win = { innerWidth: 1200, innerHeight: 800, location: { hash: '' }, addEventListener() {}, removeEventListener() {}, setTimeout: (fn) => setTimeout(fn, 0),
        localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } };
    const doc = { getElementById: () => null, activeElement: null, createElement: () => { opened++; return node(); }, body: { appendChild() {} }, addEventListener() {}, removeEventListener() {}, querySelector: () => null };
    const guide = OB.mount({ role, userId: 'u1', client, win, doc, steps: [{ title: 'a', text: 'b' }, { title: 'c', text: 'd' }] });
    await new Promise(r => setTimeout(r, 40));
    return { opened, guide };       // left without finishing, unless the test finishes it
}

describe('the tour shows once', () => {
    test('leaving halfway does not bring it back', async () => {
        const b = browser();
        assert.equal((await visit(b, null)).opened, 1);
        assert.equal((await visit(b, null)).opened, 0);
    });
    test('another browser knows from the account, which keeps its other details', async () => {
        const s = server();
        assert.equal((await visit(browser(), s.client)).opened, 1);
        assert.deepEqual(s.meta, { full_name: 'kept', tour_seen_faculty: true });
        assert.equal((await visit(browser(), s.client)).opened, 0);
        assert.equal(s.saves, 1);
    });
    test('somebody who saw it before this change gets the mark on the account, once, and no tour', async () => {
        const s = server(); const b = new Map([['cl-onboarding-faculty-u1', '{"tour":"done","folded":true}']]);
        assert.equal((await visit(b, s.client)).opened, 0);
        await visit(b, s.client);
        assert.equal(s.saves, 1);
        assert.equal(JSON.parse(b.get('cl-onboarding-faculty-u1')).folded, true);
    });
    test('when the account cannot be reached the browser mark works, and saving is tried again', async () => {
        const s = server({ fails: true }); const b = browser();
        assert.equal((await visit(b, s.client)).opened, 1);
        s.fails = false;
        assert.equal((await visit(b, s.client)).opened, 0);
        assert.equal(s.meta.tour_seen_faculty, true);
    });
    test('it can still be replayed', async () => {
        const v = await visit(new Map([['cl-onboarding-faculty-u1', '{"tour":"done"}']]), null);
        v.guide.start(0);
        assert.equal(v.guide.isOpen(), true);
        v.guide.finish();
        assert.equal(v.guide.isOpen(), false);
    });
    test('every portal passes its client, and the preview passes none', () => {
        for (const p of ['admin', 'department', 'faculty', 'registrar', 'student'])
            assert.ok(readFileSync(new URL(`../features/${p}/${p}dashboard.js`, import.meta.url), 'utf8').includes(`role: '${p}', userId: PREVIEW ? 'preview' : AUTH_UID, client: PREVIEW ? null : supabase,`), p);
    });
});
