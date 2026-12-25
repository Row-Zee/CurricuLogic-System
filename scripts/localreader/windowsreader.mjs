// windowsreader.mjs
// Reads a transcript with the text recognition built into Windows, for scripts/local-app.mjs. Nothing is uploaded and no key is needed.
// It compares the names of subjects only. The answer goes through the same checks as an answer of the AI.

import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAnswer } from '../../supabase/functions/_shared/torjudge.mjs';
import { matchNames, readPages } from './readrows.mjs';

const EXT = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'image/heif': '.heif' };

async function readWords(files) {
    const dir = await mkdtemp(join(tmpdir(), 'cl-test-'));
    try {
        const paths = [];
        for (const [i, f] of files.entries()) { const p = join(dir, `${i + 1}${EXT[f.mimeType]}`); await writeFile(p, Buffer.from(f.data, 'base64')); paths.push(p); }
        const out = await new Promise((done, fail) => execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', fileURLToPath(new URL('./ocr.ps1', import.meta.url)), ...paths],
            { maxBuffer: 64 * 1024 * 1024, timeout: 120_000, windowsHide: true }, (err, stdout, stderr) => (err ? fail(new Error(String(stderr).split('\n')[0] || err.message)) : done(stdout))));
        return JSON.parse(out).pages;
    } finally { await rm(dir, { recursive: true, force: true }); }     // the pages are not kept
}


/** [status, answer], for files and subjects that were already checked. */
export async function readWithWindows(files, list) {
    let pages;
    try { pages = await readWords(files); }
    catch (err) { console.error('Reading failed:', err.message); return [502, { error: 'Windows could not open that file. Try a JPEG, a PNG or a PDF.' }]; }
    const found = readPages(pages);
    if (!found.lines.length) return [422, { error: 'No subjects could be read. Use a larger, sharper and straight picture (at least 1200 pixels wide), or the PDF.' }];
    const { ok, ...answer } = readAnswer(JSON.stringify({ is_tor: true, school: found.school, student_name: found.studentName, grade_scale: 'unknown', lines: matchNames(found.lines, list) }), list);
    return [ok ? 200 : 422, answer];
}

/* What the scan screen says about the AI is not true with this reader. local-app.mjs changes it while serving torscan.js. */
export const WORDING = [
    ['Photos and PDFs are sent to Google Gemini to be read. Cover the address, birth date and ID number first.', 'Photos and PDFs are read on this computer and are not sent anywhere.'],
    ['AI: they usually teach the same.', 'Names only: the names are the same. What they teach was not compared.'],
    ['AI: they usually teach mostly the same.', 'Names only: the names are nearly the same. What they teach was not compared.'],
    ['AI: they usually share only a part.', 'Names only: only some words of the names match.'],
    ['The AI could not say what this covers.', 'Not described by the local reader.'],
    ["Descriptions are the AI's general knowledge.", 'The local reader compares names only.'],
];
