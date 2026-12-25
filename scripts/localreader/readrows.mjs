// readrows.mjs
// Turns the words found on a page (ocr.ps1) into the lines of a transcript, in the shape torjudge.mjs checks.
// Used by the local app only (windowsreader.mjs). It compares NAMES of subjects; it does not know what they teach.

const LEVEL = { i: '1', ii: '2', iii: '3', iv: '4' };
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/)
    .map((w) => LEVEL[w] ?? w).filter(Boolean);

/** A grade or a units cell, or null. Common misreadings of digits are put right and marked as unsure. */
export function cell(text) {
    const t = String(text).replace(/^[^\w.]+|[^\w]+$/g, '').replace(',', '.');
    if (/^\d{1,3}(\.\d{1,2})?$/.test(t)) return { text: t, sure: true };
    const fixed = t.replace(/[lI|]/g, '1').replace(/[Oo]/g, '0').replace(/[Ss]/g, '5');
    if (/^[\dlI|OoSs]\.[\dlI|OoSs]{1,2}$/.test(t)) return { text: fixed, sure: false };
    if (/^(inc|drp|drop|dropped|wd|w|ng|nc|failed|passed|crd)$/i.test(t)) return { text: t.toUpperCase(), sure: true, word: true };
    return null;
}

/** The words of one page as rows, top to bottom, straightened when the photo is tilted. */
export function rowsOf(page) {
    const slopes = page.lines.filter((l) => l.length > 2).map((l) => { const a = l[0], b = l[l.length - 1]; return (b.y + b.h / 2 - a.y - a.h / 2) / Math.max(1, b.x - a.x); });
    const slope = median(slopes);
    const words = page.lines.flat().map((w) => ({ ...w, m: w.y + w.h / 2 - slope * w.x })).sort((a, b) => a.m - b.m);
    const tall = median(words.map((w) => w.h)) || 1;
    const rows = [];
    for (const w of words) {
        const last = rows[rows.length - 1];
        if (last && w.m - last.m <= tall * 0.6) { last.words.push(w); last.m = last.words.reduce((n, x) => n + x.m, 0) / last.words.length; }
        else rows.push({ m: w.m, words: [w] });
    }
    return rows.map((r) => r.words.sort((a, b) => a.x - b.x));
}

const middle = (w) => w.x + w.w / 2;
const say = (words) => words.map((w) => w.t).join(' ');

/** { school, studentName, lines } of one or more pages. */
export function readPages(pages) {
    let school = '', studentName = '', taken = '';
    const lines = [];
    for (const page of pages) {
        let gradeAt = null, unitsAt = null;
        for (const row of rowsOf(page)) {
            const text = say(row);
            if (!school && !lines.length && /\b(university|college|institute|academy)\b/i.test(text) && !/\b(college of|bachelor|program)\b/i.test(text) && !/\d/.test(text)) { school = text; continue; }
            const named = /^(?:student'?s?\s+)?name\s*[:;.]?\s+(.+)$/i.exec(text);
            if (!studentName && !lines.length && named) { studentName = named[1]; continue; }
            const g = row.find((w) => /^(final|grades?|ratings?)$/i.test(w.t)), u = row.find((w) => /^(units?|credits?)$/i.test(w.t));
            if (g && u) { gradeAt = middle(g); unitsAt = middle(u); continue; }
            if (/\b(semester|trimester|summer)\b/i.test(text) && /\d{4}|semester/i.test(text)) { taken = text; continue; }
            if (/grading system|nothing follows|^total\b/i.test(text)) continue;

            // From the right: the cells of the row. A number close behind a word belongs to the title ("Programming 1").
            const tall = median(row.map((w) => w.h));
            const cells = [];
            let end = row.length;
            while (end > 0) {
                const w = row[end - 1], before = row[end - 2], c = cell(w.t);
                if (!c) { if (/^[^A-Za-z0-9]+$/.test(w.t)) { end--; continue; } break; }
                if (before && w.x - (before.x + before.w) < tall * 1.2 && !cell(before.t)) break;
                cells.unshift({ ...c, at: middle(w) }); end--;
            }
            const left = row.slice(0, end).filter((w) => /[A-Za-z0-9]/.test(w.t));
            // The code: letters and a number at the start of the row, in one or two pieces.
            let code = '', from = 0;
            const one = left[0]?.t ?? '', two = left[1]?.t ?? '';
            if (/^[A-Za-z]{1,8}[-.]?[A-Za-z]*\d{1,4}[A-Za-z]?$/.test(one)) { code = one; from = 1; }
            else if (/^[A-Za-z]{1,8}\.?$/.test(one) && /^\d{1,4}[A-Za-z]?$/.test(two) && left.length > 2) { code = `${one} ${two}`; from = 2; }
            const title = say(left.slice(from)).replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9).]+$/g, '');
            if (title.replace(/[^A-Za-z]/g, '').length < 3 || (!cells.length) || (!code && cells.length < 2)) continue;

            let grade = null, units = null;
            if (gradeAt != null) for (const c of cells) { if (Math.abs(c.at - gradeAt) <= Math.abs(c.at - unitsAt)) grade ??= c; else units ??= c; }
            else {
                grade = cells.find((c) => c.word || c.text.includes('.')) ?? null;
                units = [...cells].reverse().find((c) => c !== grade && !c.word && Number(c.text) <= 12) ?? null;
            }
            lines.push({ file: page.file, page: page.page, taken, code: code.toUpperCase(), title, grade: grade?.text ?? '', units: units?.text ?? '', remark: '',
                clear: !!(code && grade?.sure && units?.sure) });
        }
    }
    return { school, studentName, lines };
}

/* How alike two words are, 0 to 1, by the letter pairs they share: "Modem" and "Modern" still count. */
function near(a, b) {
    if (a === b) return 1;
    if (/\d/.test(a + b)) return 0;
    const pairs = (w) => Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2));
    const x = pairs(a), y = pairs(b), total = x.length + y.length;
    let same = 0;
    for (const p of x) { const i = y.indexOf(p); if (i >= 0) { same++; y.splice(i, 1); } }
    return total ? (2 * same) / total : 0;
}
const SMALL = new Set(['and', 'of', 'the', 'in', 'to', 'for', 'a', 'an', 'with', 'w', 'introduction', 'it']);     // too common to tell two subjects apart

/** How alike two titles are, 0 to 1. */
export function alike(a, b) {
    const x = plain(a).filter((w) => !SMALL.has(w)), y = plain(b).filter((w) => !SMALL.has(w));
    if (!x.length || !y.length) return 0;
    const best = (from, to) => from.reduce((n, w) => { const v = Math.max(...to.map((o) => near(w, o))); return n + (v >= 0.6 ? v : 0); }, 0);
    return (best(x, y) + best(y, x)) / (x.length + y.length);
}

/** Adds the subject each line could count for, by its name only. */
export function matchNames(lines, subjects) {
    return lines.map((l) => {
        const found = subjects.map((s) => ({ s, v: alike(l.title, s.title) })).sort((a, b) => b.v - a.v)[0];
        if (!found || found.v < 0.5) return { ...l, counts_for: null };
        return { ...l, counts_for: found.s.code, coverage: found.v > 0.99 ? 'same' : found.v >= 0.75 ? 'mostly' : 'partly' };
    });
}
