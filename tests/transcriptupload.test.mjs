// The transcript upload tells photos, PDFs and spreadsheets apart by what is in the file (credits.js, torscan.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../shared/js/records/credits.js');
const T = require('../shared/js/records/torscan.js');

const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const file = (name, s) => ({ name, arrayBuffer: async () => bytes(s).buffer });
const wait = () => new Promise((r) => setTimeout(r, 20));
const HEIC = '\0\0\0\x18ftypheic\0\0\0\0mif1heic';
const PHOTOS = { jpeg: '\xFF\xD8\xFF\xE1\0\x10Exif', png: '\x89PNG\r\n\x1a\n\0\0', webp: 'RIFF\0\0\0\0WEBPVP8 ', gif: 'GIF89a\0', bmp: 'BM\0\0\0\0', heic: HEIC,
    avif: '\0\0\0\x18ftypavif\0\0\0\0', tiff: 'II*\0\0\0' };

describe('what a file is comes from its first bytes', () => {
    for (const [name, s] of Object.entries(PHOTOS)) {
        test(`${name}, with a phone's empty or wrong name`, () => {
            for (const n of ['', 'image', 'scan.csv', 'scan.xlsx']) assert.equal(C.fileKind(n, bytes(s).buffer), 'photo');
        });
    }
    test('PDF, Excel, CSV and others', () => {
        assert.equal(C.fileKind('x', bytes('%PDF-1.7\0').buffer), 'pdf');
        assert.equal(C.fileKind('x.xlsx', bytes('PK\x03\x04\0').buffer), 'excel');
        assert.equal(C.fileKind('x', bytes('\xD0\xCF\x11\xE0\0').buffer), 'excel');
        assert.equal(C.fileKind('x.csv', bytes('Code,Title\nIT 1,Intro').buffer), 'text');
        assert.equal(C.fileKind('x.csv', bytes('BM 1,Business Math,1.5').buffer), 'text');
        assert.equal(C.fileKind('x.docx', bytes('PK\x03\x04\0').buffer), 'other');
        assert.equal(C.fileKind('x.mp4', bytes('\0\0\x01\xB3').buffer), 'other');
    });
});

function box() {
    const on = {};
    return { innerHTML: '', dataset: {}, addEventListener: (k, f) => { (on[k] ??= []).push(f); }, querySelector: () => null, contains: () => false,
        fire: (k, target) => { for (const f of on[k] ?? []) f({ target, preventDefault() {} }); } };
}
const button = (cr) => { const b = { dataset: { cr }, tagName: 'BUTTON', closest: () => b }; return b; };
async function upload(files, { scan, role = 'dept' }) {
    const mounted = [];
    globalThis.document = { createElement: () => box(), activeElement: null };
    globalThis.CurriculogicTorScan = { mount: (o) => mounted.push(o) };
    try {
        const b = box(); const api = C.memoryApi(scan ? { tor: T.SAMPLE } : {});
        C.mount({ api, studentId: 's1', container: b, role }); await wait();
        b.fire('click', button('bulk-open')); await wait();
        const form = b.innerHTML;
        b.fire('change', { dataset: { cr: 'b-file' }, tagName: 'INPUT', files }); await wait();
        return { b, form, mounted };
    } finally { delete globalThis.document; delete globalThis.CurriculogicTorScan; }
}

describe('the upload form', () => {
    test('scan on: photos and PDFs go to the scan, all of them', async () => {
        const files = [file('IMG_1.HEIC', HEIC), file('page2.pdf', '%PDF-1.7')];
        const { form, mounted } = await upload(files, { scan: true });
        assert.match(form, /accept="image\/\*,[^"]*\.pdf[^"]*\.xlsx/);
        assert.equal(mounted.length, 1);
        assert.deepEqual(mounted[0].files, files);
    });
    test('scan off, or the Registrar: a photo is named as a photo, never read as text', async () => {
        for (const o of [{ scan: false }, { scan: true, role: 'registrar' }]) {
            const { b, mounted } = await upload([file('a.jpg', PHOTOS.jpeg)], o);
            assert.equal(mounted.length, 0);
            assert.match(b.innerHTML, /This is a photo\. Reading photos and PDFs is not turned on here/);
            assert.doesNotMatch(b.innerHTML, /Chosen file/);
        }
    });
    test('a CSV still works with the scan on', async () => {
        const { b, mounted } = await upload([file('a.csv', 'Code,Title,Grade\nIT 1,Introduction to Computing,1.75')], { scan: true });
        assert.equal(mounted.length, 0);
        assert.match(b.innerHTML, /Chosen file: a\.csv, 1 subject read/);
    });
});

describe('the scan', () => {
    const open = (o) => { const host = box(); return { host, ui: T.mount({ host, subjects: () => [], student: () => ({}), ...o }) }; };
    test('starts with the files already chosen, and keeps the school typed before', async () => {
        const { ui } = open({ files: [file('a.HEIC', HEIC)], school: 'Sample College' }); await wait();
        assert.equal(ui.state.files[0].mimeType, 'image/heic');
        assert.equal(ui.state.school, 'Sample College');
    });
    test('hands a spreadsheet to the upload form', async () => {
        const got = []; const f = file('a.xlsx', 'PK\x03\x04\0');
        open({ files: [f], onSheet: async (x) => { got.push(x); } }); await wait();
        assert.deepEqual(got, [f]);
    });
    test('says what to do with a TIFF or RAW photo', async () => {
        const { host } = open({ files: [file('a.dng', PHOTOS.tiff)] }); await wait();
        assert.match(host.innerHTML, /TIFF or RAW photo.*Save it as JPEG or PDF/);
    });
});
