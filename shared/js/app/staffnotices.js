// staffnotices.js
//
// The "Notices" card on the Dean's and the Registrar's dashboard. The database already writes notices to them (a subject was
// credited, a student moved into or out of the programme: _credit_tell, db/150 and 151), but only the student page showed any.
//
//   StaffNotices.mount({ supabase, userId, body, note, button });   // the elements of the card
//
// Each person reads and marks only their own notices: the database's rules on `notification` allow nothing else.

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.StaffNotices = factory();
}(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const LIMIT = 10;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };

function html(rows) {
    if (!rows.length) return '<p class="dim">No notices yet. Credited subjects and students who change programme are listed here.</p>';
    return rows.map((n) => `
        <div class="req-history-item${n.is_read ? '' : ' is-unread'}">
            <span>${n.is_read ? '' : '<span class="pill info">New</span> '}${n.title ? `<strong>${esc(n.title)}.</strong> ` : ''}${esc(n.message)}</span>
            <span class="dim">${esc(day(n.created_at))}</span>
        </div>`).join('');
}

function mount({ supabase, userId, body, note, button }) {
    if (!body) return null;
    if (!supabase || !userId) { body.innerHTML = '<p class="dim">Not available in preview.</p>'; return null; }

    const read = () => supabase.from('notification').select('id, title, message, is_read, created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(LIMIT);

    async function load() {
        const { data, error } = await read();
        if (error) { console.warn('notices failed:', error.message); body.innerHTML = '<p class="dim">Could not load the notices. Reload the page to try again.</p>'; return; }
        const unread = (data ?? []).filter((n) => !n.is_read).length;
        body.innerHTML = html(data ?? []);
        if (note) note.textContent = unread ? `${unread} new` : '';
        if (button) button.hidden = !unread;
    }

    if (button) button.onclick = async () => {
        button.disabled = true;
        const { error } = await supabase.from('notification').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
        button.disabled = false;
        if (error) { console.warn('notices not marked:', error.message); if (note) note.textContent = 'Could not mark them as read'; return; }
        await load();
    };

    const first = load();
    globalThis.AutoRefresh?.start({
        probe: async () => { const { data, error } = await read(); return error ? null : JSON.stringify((data ?? []).map((n) => [n.id, n.is_read])); },
        onChange: load,
    });
    return { load, first };
}

return { mount, html };
}));
