/** 
 * Dakki ERP — Final Production Build (Persistent Session Edition)
 */

// ─── STATE ───────────────────────────────────────────────────────────────────

const DEFAULTS = {
    config: {
        appName: "Dakki ERP",
        logoUrl: "https://via.placeholder.com/40",
        theme: "theme-blue",
        backupTime: "10:00"
    },
    users: [{ id: 1, username: "master", password: "master", role: "master", department: "label" }],
    suppliers: [],
    buyers: [],
    receivers: [],
    items: [],
    units: [
        { id: 'unt-pcs', name: 'PCS' },
        { id: 'unt-kg', name: 'KG' },
        { id: 'unt-mtr', name: 'MTR' },
        { id: 'unt-set', name: 'SET' }
    ],
    departments: [
        { id: 'dept-label', name: 'Label' },
        { id: 'dept-fabrics', name: 'Fabrics' },
        { id: 'dept-finishing', name: 'Finishing' }
    ],
    records: [],
    pending_approvals: [],
    next_mrr_no: 1001
};

const DEMO_RECORDS = [
    { id: 1001, date: '2026-04-01', mrrNo: '1001', challan: 'CH-001', order: 'ORD-101', item: 'Cotton Fabric', buyer: 'ABC Ltd', unit: 'MTR', qty: 500, supplier: 'XYZ Exports', receiver: 'John', rack: 'A-01', department: 'label', remarks: '', createdBy: 'master', createdAt: '2026-04-01T09:00:00Z' },
    { id: 1002, date: '2026-04-05', mrrNo: '1002', challan: 'CH-002', order: 'ORD-102', item: 'Polyester Yarn', buyer: 'DEF Corp', unit: 'KG', qty: 250, supplier: 'Alpha Textiles', receiver: 'Sara', rack: 'B-02', department: 'label', remarks: 'Urgent', createdBy: 'master', createdAt: '2026-04-05T10:30:00Z' },
    { id: 1003, date: '2026-04-10', mrrNo: '1003', challan: 'CH-003', order: 'ORD-103', item: 'Cotton Fabric', buyer: 'GHI Inc', unit: 'MTR', qty: 300, supplier: 'XYZ Exports', receiver: 'Mike', rack: 'A-02', department: 'label', remarks: '', createdBy: 'master', createdAt: '2026-04-10T08:15:00Z' },
    { id: 1004, date: '2026-04-15', mrrNo: '1004', challan: 'CH-004', order: 'ORD-104', item: 'Buttons', buyer: 'ABC Ltd', unit: 'PCS', qty: 1000, supplier: 'FastFix Co', receiver: 'John', rack: 'C-01', department: 'label', remarks: '', createdBy: 'master', createdAt: '2026-04-15T14:00:00Z' },
    { id: 1005, date: '2026-04-20', mrrNo: '1005', challan: 'CH-005', order: 'ORD-105', item: 'Zipper', buyer: 'DEF Corp', unit: 'PCS', qty: 750, supplier: 'ZipWorld', receiver: 'Sara', rack: 'C-02', department: 'label', remarks: 'Quality A', createdBy: 'admin', createdAt: '2026-04-20T11:00:00Z' },
];


let fileHandle = null;
let appState = JSON.parse(JSON.stringify(DEFAULTS));
let currentUser = null;
let charts = {};
let reportSort = { column: 'monthYear', dir: 'desc' };
let mrrSort = { column: 'date', dir: 'desc' };
let mrrPagination = { pageSize: 10 };
let mrrInfiniteState = { loadedCount: 0, rows: [] };
const MRR_DATE_STORAGE_KEY = 'erp_mrr_selected_date';

// ─── INDEXEDDB (File Handle Persistence) ────────────────────────────────────

async function setCachedHandle(handle) {
    const db = await openDB();
    const tx = db.transaction('handles', 'readwrite');
    await tx.objectStore('handles').put(handle, 'db_handle');
}

async function getCachedHandle() {
    const db = await openDB();
    return new Promise((resolve) => {
        const req = db.transaction('handles').objectStore('handles').get('db_handle');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    });
}

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open('DakkiERP_Persistence', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('handles');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

// ─── ON LOAD: Smart Recovery ────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async function () {
    const saved = sessionStorage.getItem('erp_session');
    const cachedHandle = await getCachedHandle();

    if (saved && cachedHandle) {
        try {
            const { username } = JSON.parse(saved);
            const btn = el('btn-connect-db');

            // Check if permission is already granted (avoids rejection on auto-load)
            const perm = await cachedHandle.queryPermission({ mode: 'readwrite' });

            if (perm === 'granted') {
                btn.innerHTML = `<i class="fas fa-rotate fa-spin"></i> Auto-reconnecting as <strong>${username}</strong>...`;
                el('db-status').innerHTML = '<span class="text-blue">⚡ Restoring session...</span>';
                await connectDatabase(cachedHandle);
            } else {
                btn.innerHTML = `<i class="fas fa-rotate"></i> Reconnect as <strong>${username}</strong>`;
                el('db-status').innerHTML = '<span class="text-warning">⚠️ Click to restore database link.</span>';
                // Button click will trigger connectDatabase manually with user gesture
            }
        } catch (e) {
            console.error('Auto-reconnect failed:', e);
            sessionStorage.removeItem('erp_session');
        }
    }
});

// ─── SECURITY ────────────────────────────────────────────────────────────────

async function sha256(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

// ─── FILE SYSTEM ─────────────────────────────────────────────────────────────

async function connectDatabase(existingHandle = null) {
    try {
        if (existingHandle) {
            fileHandle = existingHandle;
            if (await fileHandle.queryPermission({ mode: 'readwrite' }) !== 'granted') {
                if (await fileHandle.requestPermission({ mode: 'readwrite' }) !== 'granted') {
                    throw new Error("Permission denied by user");
                }
            }
        } else {
            [fileHandle] = await window.showOpenFilePicker({
                types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]
            });
            await setCachedHandle(fileHandle);
        }

        const text = (await (await fileHandle.getFile()).text()).trim();
        if (text) {
            try {
                const loaded = JSON.parse(text);
                appState = {
                    config: { ...DEFAULTS.config, ...(loaded.config || {}) },
                    users: loaded.users || DEFAULTS.users,
                    suppliers: loaded.suppliers || DEFAULTS.suppliers,
                    buyers: loaded.buyers || DEFAULTS.buyers,
                    receivers: loaded.receivers || DEFAULTS.receivers,
                    items: loaded.items || DEFAULTS.items,
                    units: loaded.units || DEFAULTS.units,
                    departments: loaded.departments || DEFAULTS.departments,
                    records: loaded.records || [],
                    pending_approvals: loaded.pending_approvals || [],
                    next_mrr_no: loaded.next_mrr_no || DEFAULTS.next_mrr_no
                };

                // ✅ Merge Local Draft if it exists (survive reloads)
                const draftStr = localStorage.getItem('erp_state_draft');
                if (draftStr) {
                    try {
                        const draft = JSON.parse(draftStr);
                        // Trust the draft if it has a different record set or pending approvals
                        // We compare serialized records to detect any change (edit/delete/add)
                        const hasChanges = JSON.stringify(draft.records) !== JSON.stringify(appState.records) ||
                            (draft.pending_approvals?.length !== appState.pending_approvals?.length);

                        if (hasChanges) {
                            appState.records = draft.records;
                            appState.next_mrr_no = draft.next_mrr_no;
                            appState.pending_approvals = draft.pending_approvals || [];
                            if (el('sync-pending-indicator')) el('sync-pending-indicator').style.display = 'block';
                        }
                    } catch { }
                }

            } catch { await flush(); }
        } else {
            await flush();
        }

        normalizeUserProfiles();
        applyConfig();

        // Check for saved session — auto-login
        const savedSession = sessionStorage.getItem('erp_session');
        if (savedSession) {
            try {
                const session = JSON.parse(savedSession);
                const user = getUserFromSession(session);
                if (user) {
                    currentUser = user;
                    el('splash-screen').classList.add('hidden');
                    el('login-screen').classList.add('hidden'); // Ensure login is hidden
                    el('app-shell').classList.remove('hidden');
                    setupUserUI();
                    initCharts();
                    const lastView = sessionStorage.getItem('erp_current_view') || 'dashboard';
                    showView(lastView);
                    toast(`👋 Reconnected: ${user.username}`);
                    return;
                }
            } catch { }
        }

        // If no session or user not found, show login
        el('splash-screen').classList.add('hidden');
        el('login-screen').classList.remove('hidden');
        el('db-status').textContent = '✅ Database Linked!';

    } catch (err) {
        console.error(err);
        if (err.name !== 'AbortError')
            el('db-status').textContent = '❌ ' + err.message;
        if (existingHandle) {
            const db = await openDB();
            db.transaction('handles', 'readwrite').objectStore('handles').delete('db_handle');
            el('btn-connect-db').innerHTML = '<i class="fas fa-plug"></i> Connect Database';
        }
    }
}

async function flush(isManual = false) {
    if (!fileHandle) return;

    const btn = el('btn-sync');
    const originalContent = btn ? btn.innerHTML : '';

    try {
        if (isManual && btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Syncing...';
        }

        const w = await fileHandle.createWritable();
        await w.write(JSON.stringify(appState, null, 2));
        await w.close();

        if (el('sync-pending-indicator')) el('sync-pending-indicator').style.display = 'none';
        if (el('btn-sync')) el('btn-sync').classList.remove('sync-pending');
        localStorage.removeItem('erp_state_draft');

        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        if (el('sync-time')) el('sync-time').textContent = `Synced ${timeStr}`;

        if (isManual) toast('✅ Data synced to JSON file successfully.');
    } catch (e) {
        console.error('Flush error:', e);
        if (isManual) toast('❌ Sync Failed! Please check file permissions.', 'error');
    } finally {
        if (isManual && btn) {
            btn.disabled = false;
            btn.innerHTML = originalContent;
        }
    }
}

let _flushTimer = null;
function saveToLocal() {
    localStorage.setItem('erp_state_draft', JSON.stringify(appState));
    if (el('sync-pending-indicator')) el('sync-pending-indicator').style.display = 'block';
    if (el('btn-sync')) el('btn-sync').classList.add('sync-pending');

    // ⚡ Instant Auto-Sync: Saves to JSON almost immediately (100ms).
    // WARNING: This will cause constant reloads unless you ignore data.json
    // in your editor's Live Server settings.
    clearTimeout(_flushTimer);
    _flushTimer = setTimeout(() => {
        flush(false);
    }, 100); 
}

const MRR_FORM_DRAFT_KEY = 'erp_mrr_form_draft';

function saveMrrFormDraft() {
    const form = el('mrr-form');
    if (!form) return;
    const data = {};
    const formData = new FormData(form);
    // FormData doesn't capture disabled fields or sometimes selects easily in this setup
    // Let's manually grab the important ones
    const fields = [
        'mrr-date', 'mrr-challan', 'mrr-order', 'mrr-item', 'mrr-buyer', 
        'mrr-unit', 'mrr-qty', 'mrr-supplier', 'mrr-receiver', 'mrr-rack', 
        'mrr-department', 'mrr-remarks'
    ];
    fields.forEach(id => {
        const val = el(id)?.value;
        if (val !== undefined) data[id] = val;
    });
    localStorage.setItem(MRR_FORM_DRAFT_KEY, JSON.stringify(data));
}

function restoreMrrFormDraft() {
    const saved = localStorage.getItem(MRR_FORM_DRAFT_KEY);
    if (!saved) return;
    try {
        const data = JSON.parse(saved);
        Object.entries(data).forEach(([id, val]) => {
            const field = el(id);
            if (field) field.value = val;
        });
    } catch (e) {}
}

function clearMrrFormDraft() {
    localStorage.removeItem(MRR_FORM_DRAFT_KEY);
}

const debouncedFlush = saveToLocal; // Change debouncedFlush to only save locally

function setSyncStatus(state) {
    // Legacy support or simplified indicator
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

async function login(username, password) {
    normalizeUserProfiles();
    const hashed = await sha256(password);
    const user = appState.users.find(u =>
        u.username.toLowerCase() === username.trim().toLowerCase()
    );
    if (!user) return false;

    const ok = user.password === hashed || user.password === password.trim();
    if (!ok) return false;

    // Migrate plain-text → hash
    if (user.password === password.trim()) {
        user.password = hashed;
        // Don't flush automatically to avoid initial reload loop
        saveToLocal();
    }

    currentUser = user;
    persistSession(user);
    el('login-screen').classList.add('hidden');
    el('app-shell').classList.remove('hidden');
    setupUserUI();
    initCharts();
    showView('dashboard');
    return true;
}

function logout() {
    currentUser = null;
    sessionStorage.removeItem('erp_session');
    localStorage.removeItem('erp_state_draft'); // Clear draft on logout
    el('app-shell').classList.add('hidden');
    el('login-screen').classList.remove('hidden');
    if (el('username')) el('username').value = '';
    if (el('password')) el('password').value = '';
    el('login-error').classList.add('hidden');
}

function can(action) {
    if (!currentUser) return false;
    if (currentUser.role === 'master' || currentUser.role === 'admin') return true;
    return action === 'create';
}

// ─── NAVIGATION ──────────────────────────────────────────────────────────────

function showView(id) {
    qAll('.view').forEach(v => v.classList.remove('active'));
    qAll('.nav-link').forEach(l => l.classList.remove('active'));

    const view = el(`view-${id}`);
    const link = q(`[data-view="${id}"]`);
    if (view) view.classList.add('active');
    if (link) link.classList.add('active');

    el('view-title').textContent = id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

    const handlers = {
        dashboard: updateDashboard,
        'mrr-entry': prepareForm,
        'mrr-logs': () => renderTable(),
        reports: renderReports,
        approvals: renderApprovals,
        settings: loadSettings,
        'master-data': loadMasterData
    };
    if (handlers[id]) handlers[id]();

    updateFloatingMrrButton(id);
    updateSettingsSaveButton(id);

    // Save view state for persistence across reloads
    sessionStorage.setItem('erp_current_view', id);
}

function updateSettingsSaveButton(activeView) {
    const btn = el('btn-save-settings');
    if (!btn) return;
    btn.classList.toggle('hidden', activeView !== 'settings');
}

// ─── MRR FORM ────────────────────────────────────────────────────────────────

function prepareForm() {
    el('mrr-no').value = getCurrentUserNextMrrNo();
    el('mrr-date').value = getPersistedMrrDate() || formatDateForInput(new Date());
    populateFormSelects();
    
    // Restore any draft data (survive reloads)
    restoreMrrFormDraft();

    // 🎯 Auto-focus on Challan No (after reload or view switch)
    setTimeout(() => {
        const challanInput = el('mrr-challan');
        if (challanInput) {
            challanInput.focus();
            challanInput.select();
        }
    }, 200);
    
    // Attach change listeners to every field to save draft
    const fields = [
        'mrr-date', 'mrr-challan', 'mrr-order', 'mrr-item', 'mrr-buyer', 
        'mrr-unit', 'mrr-qty', 'mrr-supplier', 'mrr-receiver', 'mrr-rack', 
        'mrr-department', 'mrr-remarks'
    ];
    fields.forEach(id => {
        el(id)?.addEventListener('input', saveMrrFormDraft);
        el(id)?.addEventListener('change', saveMrrFormDraft);
    });
}

el('mrr-form').addEventListener('submit', e => {
    e.preventDefault();
    const get = id => el(id).value;
    const nextMrrNo = String(getCurrentUserNextMrrNo()).trim();

    if (!nextMrrNo) {
        toast('Please set your MRR number first from profile.', 'error');
        return;
    }

    const duplicate = appState.records.some(r => String(r.mrrNo).trim() === nextMrrNo);
    if (duplicate) {
        alert(`Duplicate MRR No "${nextMrrNo}" is not allowed. Please set a different MRR No from your profile.`);
        toast(`Duplicate MRR No ${nextMrrNo} detected.`, 'error');
        return;
    }

    const record = {
        id: Date.now(),
        date: get('mrr-date'),
        mrrNo: nextMrrNo,
        challan: get('mrr-challan'),
        order: get('mrr-order'),
        item: get('mrr-item'),
        buyer: get('mrr-buyer'),
        unit: get('mrr-unit'),
        qty: parseFloat(get('mrr-qty')) || 0,
        supplier: get('mrr-supplier'),
        receiver: get('mrr-receiver'),
        rack: get('mrr-rack'),
        department: get('mrr-department'),
        remarks: get('mrr-remarks'),
        createdBy: currentUser.username,
        createdAt: new Date().toISOString()
    };

    appState.records.push(record);
    currentUser.nextMrrNo = Number(nextMrrNo) + 1;
    currentUser.mrrCount = Number(currentUser.mrrCount || 0) + 1;
    appState.next_mrr_no = Math.max(Number(appState.next_mrr_no || 0), Number(currentUser.nextMrrNo || 0));
    // Selective reset: Clear only transactional fields
    ['mrr-challan', 'mrr-order', 'mrr-qty'].forEach(id => {
        const field = el(id);
        if (field) field.value = '';
    });
    el('mrr-no').value = getCurrentUserNextMrrNo();

    // 💾 Important: Save the state of the form (with sticky fields) to localStorage 
    // BEFORE triggering the sync/reload so they survive the refresh.
    saveMrrFormDraft(); 

    saveToLocal(); // Saves to memory immediately, file later
    toast(`✅ MRR ${record.mrrNo} recorded`);

    // 🎯 Auto-focus back to Challan No for the next entry
    setTimeout(() => {
        const challanInput = el('mrr-challan');
        if (challanInput) {
            challanInput.focus();
            challanInput.select();
        }
    }, 100);
});

el('mrr-date')?.addEventListener('change', e => {
    persistMrrDate(e.target.value);
});

el('mrr-form')?.addEventListener('reset', () => {
    setTimeout(() => {
        el('mrr-date').value = getPersistedMrrDate() || formatDateForInput(new Date());
        el('mrr-no').value = getCurrentUserNextMrrNo();
        clearMrrFormDraft(); // Also clear the persistent draft
    }, 0);
});

// ─── LOGS TABLE ──────────────────────────────────────────────────────────────

el('log-search').addEventListener('input', e => {
    renderTable(e.target.value);
});

el('log-search-field')?.addEventListener('change', () => {
    renderTable(el('log-search').value);
});

el('log-month-filter')?.addEventListener('change', () => {
    renderTable(el('log-search').value);
});

function appendMrrRows(rows) {
    const tbody = el('mrr-table-body');
    if (!tbody || !rows.length) return;

    rows.forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${fmtDate(r.date)}</td>
            <td><strong>${r.mrrNo}</strong></td>
            <td>${r.challan || '-'}</td>
            <td>${r.item || '-'}</td>
            <td>${r.order || '-'}</td>
            <td>${r.qty} ${r.unit || ''}</td>
            <td>${r.supplier || '-'}</td>
            <td>${r.buyer || '-'}</td>
            <td class="action-cell">
                <button class="btn-icon text-blue" title="Edit"   onclick="editMRR(${r.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-icon text-red"  title="Delete" onclick="delMRR(${r.id})"><i class="fas fa-trash"></i></button>
            </td>`;
        tbody.appendChild(tr);
    });
}

function loadMoreMrrRows() {
    const total = mrrInfiniteState.rows.length;
    if (mrrInfiniteState.loadedCount >= total) {
        updatePaginationUI(mrrInfiniteState.loadedCount, total);
        return;
    }

    const nextCount = Math.min(mrrInfiniteState.loadedCount + mrrPagination.pageSize, total);
    const nextRows = mrrInfiniteState.rows.slice(mrrInfiniteState.loadedCount, nextCount);
    const loadedThisStep = nextRows.length;
    appendMrrRows(nextRows);
    mrrInfiniteState.loadedCount = nextCount;
    console.log(`[MRR Logs] Loaded ${loadedThisStep} rows on scroll. Total loaded: ${mrrInfiniteState.loadedCount}/${total}`);
    updatePaginationUI(mrrInfiniteState.loadedCount, total);
}

function handleMrrInfiniteScroll() {
    const scrollBox = el('mrr-log-table-container');
    if (!scrollBox) return;

    const nearBottom = scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 80;
    if (nearBottom) loadMoreMrrRows();
}

function initMrrInfiniteScroll() {
    const scrollBox = el('mrr-log-table-container');
    if (!scrollBox || scrollBox.dataset.infiniteBound === 'true') return;

    scrollBox.addEventListener('scroll', handleMrrInfiniteScroll);
    scrollBox.dataset.infiniteBound = 'true';
}

function updateLogMonthFilter() {
    const filterEl = el('log-month-filter');
    if (!filterEl) return;
    const currentVal = filterEl.value;

    const months = [...new Set(appState.records.map(r => {
        const d = new Date(r.date);
        return isNaN(d) ? null : d.toLocaleString('default', { month: 'long', year: 'numeric' });
    }))].filter(m => m).sort((a, b) => new Date(b) - new Date(a));

    filterEl.innerHTML = '<option value="all">All Months</option>';
    months.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        filterEl.appendChild(opt);
    });

    filterEl.value = currentVal;
    if (filterEl.selectedIndex === -1) filterEl.value = 'all';
}

function renderTable(filter = '') {
    initMrrInfiniteScroll();
    updateLogMonthFilter();
    const fl = filter.toLowerCase().trim();
    const field = el('log-search-field')?.value || 'all';
    const monthFilter = el('log-month-filter')?.value || 'all';
    const userDept = currentUser.department || 'Label';
    const isAdmin = currentUser.role === 'master' || currentUser.role === 'admin';

    const allFiltered = appState.records
        .filter(r => {
            // Department Filter - regular users only see their department
            if (!isAdmin) {
                if ((r.department || 'label') !== userDept && r.department !== userDept) {
                    return false;
                }
            }

            // Month Filter
            if (monthFilter !== 'all') {
                const d = new Date(r.date);
                const m = isNaN(d) ? '' : d.toLocaleString('default', { month: 'long', year: 'numeric' });
                if (m !== monthFilter) return false;
            }

            if (!fl) return true;

            if (field === 'all') {
                return (r.mrrNo != null ? r.mrrNo.toString().toLowerCase().trim().includes(fl) : false) ||
                    (r.challan != null ? r.challan.toString().toLowerCase().trim().includes(fl) : false) ||
                    (r.order != null ? r.order.toString().toLowerCase().trim().includes(fl) : false) ||
                    (r.item ? r.item.toLowerCase().trim().includes(fl) : false) ||
                    (r.supplier ? r.supplier.toLowerCase().trim().includes(fl) : false) ||
                    (r.buyer ? r.buyer.toLowerCase().trim().includes(fl) : false);
            } else {
                const val = r[field];
                return val != null ? val.toString().toLowerCase().trim().includes(fl) : false;
            }
        })
        .sort((a, b) => {
            const col = mrrSort.column;
            let valA = a[col] || '';
            let valB = b[col] || '';

            // Numeric handling
            if (col === 'qty' || col === 'id' || col === 'mrrNo') {
                valA = parseFloat(valA) || 0;
                valB = parseFloat(valB) || 0;
            } else {
                valA = valA.toString().toLowerCase();
                valB = valB.toString().toLowerCase();
            }

            if (valA < valB) return mrrSort.dir === 'asc' ? -1 : 1;
            if (valA > valB) return mrrSort.dir === 'asc' ? 1 : -1;
            return 0;
        });

    const tbody = el('mrr-table-body');
    tbody.innerHTML = '';
    mrrInfiniteState.rows = allFiltered;
    mrrInfiniteState.loadedCount = 0;

    const scrollBox = el('mrr-log-table-container');
    if (scrollBox) scrollBox.scrollTop = 0;

    if (!allFiltered.length) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--text-secondary)">No records found</td></tr>';
        updatePaginationUI(0, 0);
        return;
    }

    loadMoreMrrRows();
    updateSortIcons();
}

function updateSortIcons() {
    qAll('#mrr-table th.sortable').forEach(th => {
        th.classList.remove('active');
        const icon = th.querySelector('i');
        if (icon) icon.className = 'fas fa-sort';
    });

    // Find the th that was clicked by looking at its onclick attribute
    const activeTh = q(`#mrr-table th[onclick*="'${mrrSort.column}'"]`);
    if (activeTh) {
        activeTh.classList.add('active');
        const icon = activeTh.querySelector('i');
        if (icon) {
            icon.className = mrrSort.dir === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
        }
    }
}

window.sortLogs = function (col) {
    if (mrrSort.column === col) {
        mrrSort.dir = mrrSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
        mrrSort.column = col;
        mrrSort.dir = 'asc';
    }
    renderTable(el('log-search').value);
}

function updatePaginationUI(loaded, total) {
    const info = el('mrr-pagination-info');
    if (info) {
        info.textContent = total === 0
            ? 'Showing 0 of 0 entries'
            : `Showing ${loaded} of ${total} entries (scroll to load more)`;
    }

    const pageInput = el('mrr-page-input');
    const totalPagesEl = el('mrr-total-pages');
    const currentPage = Math.max(1, Math.ceil(loaded / mrrPagination.pageSize));
    const totalPages = Math.max(1, Math.ceil(total / mrrPagination.pageSize));
    if (pageInput) pageInput.value = currentPage;
    if (totalPagesEl) totalPagesEl.textContent = totalPages;

    const prevBtn = el('btn-mrr-prev');
    const nextBtn = el('btn-mrr-next');

    if (prevBtn) prevBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = loaded >= total;
}

window.changeMrrPage = function (delta) {
    if (delta > 0) loadMoreMrrRows();
};

window.jumpToMrrPage = function (val) {
    const page = parseInt(val);
    if (isNaN(page) || page < 1) return;

    const targetCount = Math.min(page * mrrPagination.pageSize, mrrInfiniteState.rows.length);
    while (mrrInfiniteState.loadedCount < targetCount) {
        const before = mrrInfiniteState.loadedCount;
        loadMoreMrrRows();
        if (mrrInfiniteState.loadedCount === before) break;
    }
};

// ─── CRUD ────────────────────────────────────────────────────────────────────

window.editMRR = function (id) {
    const r = appState.records.find(x => x.id === id);
    if (!r) return;

    // Ensure edit dropdowns always have latest master data options
    populateFormSelects();

    // Populate department select
    const deptSelect = el('edit-department');
    const departments = appState.departments || [];
    const options = departments.map(dept => `<option value="${dept.name}">${dept.name}</option>`).join('');
    deptSelect.innerHTML = `<option value="">-- Select Department --</option>${options}`;

    // Show full edit modal for everyone (as requested)
    el('edit-id').value = r.id;
    el('edit-date').value = r.date;
    el('edit-mrr-no').value = r.mrrNo;
    el('edit-challan').value = r.challan;
    el('edit-order').value = r.order;
    el('edit-item').value = r.item;
    el('edit-buyer').value = r.buyer;
    el('edit-unit').value = r.unit || 'PCS';
    el('edit-qty').value = r.qty;
    el('edit-supplier').value = r.supplier;
    el('edit-receiver').value = r.receiver;
    el('edit-rack').value = r.rack || '';
    el('edit-remarks').value = r.remarks || '';
    el('edit-department').value = r.department || 'Label';

    el('edit-modal').classList.remove('hidden');
};

el('edit-mrr-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = Number(el('edit-id').value);
    const r = appState.records.find(x => x.id === id);
    if (!r) return;

    const proposed = {
        ...r,
        date: el('edit-date').value,
        challan: el('edit-challan').value,
        order: el('edit-order').value,
        item: el('edit-item').value,
        buyer: el('edit-buyer').value,
        unit: el('edit-unit').value,
        qty: parseFloat(el('edit-qty').value),
        supplier: el('edit-supplier').value,
        receiver: el('edit-receiver').value,
        rack: el('edit-rack').value,
        department: el('edit-department').value,
        remarks: el('edit-remarks').value
    };

    if (can('edit')) {
        // Master/Admin can save directly
        const idx = appState.records.findIndex(x => x.id === id);
        if (idx !== -1) appState.records[idx] = proposed;
        saveToLocal();
        renderTable(el('log-search').value);
        updateDashboard();
        toast(`✅ MRR ${r.mrrNo} updated!`);
    } else {
        // Standard user must submit for approval
        appState.pending_approvals.push({
            id: Date.now(),
            type: 'edit',
            originalId: id,
            originalData: { ...r },
            proposedData: proposed,
            requester: currentUser.username,
            timestamp: new Date().toISOString()
        });
        saveToLocal();
        updateBadge();
        toast('📝 Edit request submitted for Master approval.');
    }

    el('edit-modal').classList.add('hidden');
});

window.delMRR = function (id) {
    const r = appState.records.find(x => x.id === id);
    if (!r) return;

    if (can('delete')) {
        if (!confirm(`Are you sure you want to delete MRR ${r.mrrNo}?`)) return;
        appState.records = appState.records.filter(x => x.id !== id);
        saveToLocal();
        renderTable(el('log-search').value);
        updateDashboard();
        toast(`🗑️ MRR ${r.mrrNo} deleted.`);
    } else {
        if (!confirm('Submit a deletion request?')) return;
        appState.pending_approvals.push({
            id: Date.now(), type: 'delete',
            originalId: id, originalData: { ...r },
            proposedData: null,
            requester: currentUser.username,
            timestamp: new Date().toISOString()
        });
        saveToLocal();
        updateBadge();
        toast('Deletion request submitted.');
    }
};

// ─── APPROVALS ───────────────────────────────────────────────────────────────

function renderApprovals() {
    const tbody = el('approvals-table-body');
    tbody.innerHTML = '';

    if (!appState.pending_approvals.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-secondary)">No pending approvals</td></tr>';
        return;
    }

    appState.pending_approvals.forEach(req => {
        const orig = req.originalData;
        const prop = req.proposedData;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><span class="badge ${req.type === 'edit' ? 'blue' : 'red'}">${req.type.toUpperCase()}</span></td>
            <td>${req.requester}</td>
            <td>MRR: ${orig?.mrrNo || '-'} | Qty: ${orig?.qty ?? '-'}</td>
            <td>${prop ? 'Qty: ' + prop.qty : '<em>REMOVE RECORD</em>'}</td>
            <td class="action-cell">
                <button class="btn-primary" style="padding:8px 16px" onclick="approveReq(${req.id})"><i class="fas fa-check"></i> Approve</button>
                <button class="btn-secondary" style="padding:8px 16px" onclick="rejectReq(${req.id})"><i class="fas fa-times"></i> Reject</button>
            </td>`;
        tbody.appendChild(tr);
    });
}

window.approveReq = function (id) {
    const req = appState.pending_approvals.find(a => a.id === id);
    if (!req) return;
    if (req.type === 'edit') {
        const idx = appState.records.findIndex(r => r.id === req.originalId);
        if (idx !== -1) appState.records[idx] = { ...req.proposedData };
    } else {
        appState.records = appState.records.filter(r => r.id !== req.originalId);
    }
    appState.pending_approvals = appState.pending_approvals.filter(a => a.id !== id);
    saveToLocal();
    renderApprovals();
    updateBadge();
    toast('Request approved.');
};

window.rejectReq = function (id) {
    appState.pending_approvals = appState.pending_approvals.filter(a => a.id !== id);
    saveToLocal();
    renderApprovals();
    updateBadge();
    toast('Request rejected.');
};

// ─── DASHBOARD CHARTS ────────────────────────────────────────────────────────

function initCharts() {
    destroyCharts();

    const dark = { color: 'rgba(255,255,255,0.05)', drawBorder: false };
    const legendOpts = {
        position: 'bottom',
        labels: {
            color: '#94a3b8',
            padding: 15,
            boxWidth: 12,
            font: { size: 11, family: "'Inter', sans-serif" }
        }
    };
    const COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4', '#f97316', '#ec4899'];

    const make = (id, cfg) => {
        const ctx = el(id)?.getContext('2d');
        return ctx ? new Chart(ctx, cfg) : null;
    };

    charts.items = make('chart-items', {
        type: 'bar',
        data: { labels: [], datasets: [{ label: 'Qty', data: [], backgroundColor: COLORS, borderRadius: 8 }] },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, grid: dark, ticks: { color: '#64748b' } }, x: { grid: { display: false }, ticks: { color: '#64748b' } } }
        }
    });

    charts.suppliers = make('chart-suppliers', {
        type: 'doughnut',
        data: { labels: [], datasets: [{ data: [], backgroundColor: COLORS, borderWidth: 2, borderColor: '#111827' }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: legendOpts }
        }
    });

    charts.buyers = make('chart-buyers', {
        type: 'doughnut',
        data: { labels: [], datasets: [{ data: [], backgroundColor: COLORS, borderWidth: 2, borderColor: '#111827' }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: legendOpts }
        }
    });

    updateDashboard();
}

function destroyCharts() {
    ['items', 'suppliers', 'buyers'].forEach(k => { if (charts[k]) { charts[k].destroy(); charts[k] = null; } });
}

function updateDashboard() {
    const total = appState.records.reduce((s, r) => s + (parseFloat(r.qty) || 0), 0);

    const now = new Date();
    const thisMonthTotal = appState.records.reduce((s, r) => {
        const d = new Date(r.date);
        return (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear())
            ? s + (parseFloat(r.qty) || 0)
            : s;
    }, 0);

    el('stat-total-qty').textContent = total.toLocaleString();
    el('stat-total-mrr').textContent = appState.records.length;
    el('stat-this-month').textContent = thisMonthTotal.toLocaleString();
    el('stat-pending').textContent = appState.pending_approvals.length;
    updateDashboardInsights();

    const timeEl = el('sync-time');
    if (timeEl) timeEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    renderRecentActivities();
    renderBuyerVolumeList();
    renderDailyRecordList();
    updateCharts();
}

function updateDashboardInsights() {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const start30 = new Date(today);
    start30.setDate(start30.getDate() - 30);

    let todayQty = 0;
    const buyers30 = new Set();
    const suppliers30 = new Set();
    const buyerQtyMap = {};

    appState.records.forEach(r => {
        const qty = parseFloat(r.qty) || 0;
        const dt = parseRecordDate(r.date);
        if (!dt) return;

        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        if (key === todayKey) todayQty += qty;

        if (dt >= start30) {
            if (r.buyer) buyers30.add(r.buyer);
            if (r.supplier) suppliers30.add(r.supplier);
        }

        const buyer = r.buyer || 'N/A';
        buyerQtyMap[buyer] = (buyerQtyMap[buyer] || 0) + qty;
    });

    const topBuyer = Object.entries(buyerQtyMap).sort((a, b) => b[1] - a[1])[0];

    if (el('insight-today-qty')) el('insight-today-qty').textContent = todayQty.toLocaleString();
    if (el('insight-active-buyers')) el('insight-active-buyers').textContent = buyers30.size;
    if (el('insight-active-suppliers')) el('insight-active-suppliers').textContent = suppliers30.size;
    if (el('insight-top-buyer')) {
        el('insight-top-buyer').textContent = topBuyer ? `${topBuyer[0]} (${topBuyer[1].toLocaleString()})` : '-';
    }
}

function renderRecentActivities() {
    const container = el('dashboard-recent-list');
    if (!container) return;

    const recents = [...appState.records]
        .sort((a, b) => (b.id || 0) - (a.id || 0))
        .slice(0, 6);

    container.innerHTML = recents.length ? '' : '<p class="recent-item-sub" style="text-align:center;padding:20px">No recent transactions</p>';

    recents.forEach(r => {
        const div = document.createElement('div');
        div.className = 'recent-item';
        div.innerHTML = `
            <div class="recent-main">
                <span class="recent-item-title">${r.item}</span>
                <span class="recent-item-sub">MRR: ${r.mrrNo} • ${r.supplier} • ${fmtDate(r.date)}</span>
            </div>
            <div class="recent-qty">${parseFloat(r.qty).toLocaleString()} ${r.unit || ''}</div>
        `;
        container.appendChild(div);
    });
}

function renderBuyerVolumeList() {
    const container = el('buyer-volume-list');
    if (!container) return;

    const byBuyer = {};
    appState.records.forEach(r => {
        const buyer = r.buyer || 'N/A';
        byBuyer[buyer] = (byBuyer[buyer] || 0) + (parseFloat(r.qty) || 0);
    });

    const rows = Object.entries(byBuyer)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);

    if (!rows.length) {
        container.innerHTML = '<p class="recent-item-sub" style="text-align:center;padding:20px">No buyer records</p>';
        return;
    }

    const peak = rows[0][1] || 1;
    container.innerHTML = rows.map(([name, qty]) => {
        const ratio = Math.max(8, Math.round((qty / peak) * 100));
        return `
            <div class="buyer-volume-item">
                <div class="buyer-volume-head">
                    <span class="buyer-volume-name">${name}</span>
                    <span class="buyer-volume-value">${qty.toLocaleString()}</span>
                </div>
                <div class="buyer-volume-bar">
                    <div class="buyer-volume-fill" style="width:${ratio}%"></div>
                </div>
            </div>
        `;
    }).join('');
}

function parseRecordDate(value) {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    const isoDate = new Date(raw);
    if (!isNaN(isoDate)) return isoDate;

    const parts = raw.split(/[-/]/).map(v => parseInt(v, 10));
    if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return null;

    let year;
    let month;
    let day;

    if (String(parts[0]).length === 4) {
        year = parts[0];
        month = parts[1];
        day = parts[2];

        // Handle malformed YYYY-DD-MM records like 2025-13-09.
        if (month > 12 && day <= 12) {
            const swapped = month;
            month = day;
            day = swapped;
        }
    } else if (String(parts[2]).length === 4) {
        day = parts[0];
        month = parts[1];
        year = parts[2];
    } else {
        return null;
    }

    const dt = new Date(year, month - 1, day);
    if (
        dt.getFullYear() !== year ||
        dt.getMonth() !== month - 1 ||
        dt.getDate() !== day
    ) return null;

    return dt;
}

function formatDisplayDate(dateObj) {
    return dateObj.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

function renderDailyRecordList() {
    const container = el('dashboard-daily-record-list');
    if (!container) return;

    const dayMap = {};
    appState.records.forEach(r => {
        const dt = parseRecordDate(r.date);
        if (!dt) return;
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        if (!dayMap[key]) dayMap[key] = { qty: 0, count: 0, buyers: new Set(), suppliers: new Set() };
        dayMap[key].qty += parseFloat(r.qty) || 0;
        dayMap[key].count += 1;
        if (r.buyer) dayMap[key].buyers.add(r.buyer);
        if (r.supplier) dayMap[key].suppliers.add(r.supplier);
    });

    const days = Object.entries(dayMap)
        .sort((a, b) => parseRecordDate(b[0]) - parseRecordDate(a[0]))
        .slice(0, 7);

    if (!days.length) {
        container.innerHTML = '<p class="recent-item-sub" style="text-align:center;padding:20px">No daily records found</p>';
        return;
    }

    container.innerHTML = days.map(([date, info]) => `
        <div class="daily-record-item">
            <div class="daily-record-date">${formatDisplayDate(parseRecordDate(date))}</div>
            <div class="daily-record-qty">${info.qty.toLocaleString()}</div>
            <div class="daily-record-count">${info.count} MRR ${info.count === 1 ? 'entry' : 'entries'}</div>
            <div class="daily-record-meta">Buyers: ${info.buyers.size} • Suppliers: ${info.suppliers.size}</div>
        </div>
    `).join('');
}

function updateCharts() {
    if (!charts.items) return;

    const now = new Date();
    const monthly = appState.records.filter(r => {
        const d = new Date(r.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });

    const agg = (recs, key, valFn, limit = 0) => {
        const map = {};
        recs.forEach(r => {
            const k = r[key] || 'N/A';
            map[k] = (map[k] || 0) + valFn(r);
        });

        let entries = Object.entries(map).sort((a, b) => b[1] - a[1]);

        if (limit > 0 && entries.length > limit) {
            const top = entries.slice(0, limit);
            const rest = entries.slice(limit);
            const othersSum = rest.reduce((s, e) => s + e[1], 0);
            entries = [...top, ['Others', othersSum]];
        }

        return { labels: entries.map(e => e[0]), data: entries.map(e => e[1]) };
    };

    const items = agg(monthly, 'item', r => parseFloat(r.qty) || 0, 7);
    const suppliers = agg(appState.records, 'supplier', () => 1, 6);
    const buyers = agg(appState.records, 'buyer', r => parseFloat(r.qty) || 0, 6);

    setChartData(charts.items, items);
    setChartData(charts.suppliers, suppliers);
    setChartData(charts.buyers, buyers);
}

function setChartData(chart, { labels, data }) {
    if (!chart) return;
    chart.data.labels = labels;
    chart.data.datasets[0].data = data;
    chart.data.datasets[0].backgroundColor =
        ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4', '#f97316', '#ec4899'].slice(0, labels.length);
    chart.update();
}

function populateDepartmentsForUsers() {
    const deptSelect = el('new-department');
    if (!deptSelect) return;
    
    const departments = appState.departments || [];
    const options = departments.map(dept => `<option value="${dept.name}">${dept.name}</option>`).join('');
    deptSelect.innerHTML = `<option value="">-- Select Department --</option>${options}`;
    if (departments.length > 0) {
        deptSelect.value = departments[0].name;
    }
}

// ─── SETTINGS ────────────────────────────────────────────────────────────────

function loadSettings() {
    const c = appState.config;
    el('set-app-name').value = c.appName;
    el('set-logo-url').value = c.logoUrl;
    el('set-backup-time').value = c.backupTime;
    qAll('.theme-opt').forEach(b => b.classList.toggle('active', b.dataset.theme === c.theme));

    if (currentUser.role === 'master' || currentUser.role === 'admin') {
        el('admin-user-management').classList.remove('hidden');
        renderUserList();

        // Admins can only create "user" role accounts
        const roleSelect = el('new-role');
        if (roleSelect) {
            if (currentUser.role === 'admin') {
                roleSelect.value = 'user';
                roleSelect.disabled = true;
            } else {
                roleSelect.disabled = false;
            }
        }

        // Populate departments dropdown
        populateDepartmentsForUsers();
    } else {
        el('admin-user-management').classList.add('hidden');
    }
}

function loadMasterData() {
    normalizeMasterDataState();
    renderMasterDataLists();
    setupMasterDataNavigation();
    updateCategoryBadges();
}

// ─── MASTER DATA MANAGEMENT ──────────────────────────────────────────────────

const MASTER_DATA_FIELD_MAP = {
    suppliers: { inputId: 'new-supplier-name', listId: 'supplier-list', label: 'supplier' },
    buyers: { inputId: 'new-buyer-name', listId: 'buyer-list', label: 'buyer' },
    receivers: { inputId: 'new-receiver-name', listId: 'receiver-list', label: 'receiver' },
    items: { inputId: 'new-item-name', listId: 'item-list', label: 'item' },
    units: { inputId: 'new-unit-name', listId: 'unit-list', label: 'unit' },
    departments: { inputId: 'new-department-name', listId: 'department-list', label: 'department' }
};
let masterEditContext = null;

function normalizeMasterDataState() {
    Object.keys(MASTER_DATA_FIELD_MAP).forEach(type => {
        const raw = appState[type];
        const arr = Array.isArray(raw) ? raw : [];
        appState[type] = arr
            .map(item => {
                if (typeof item === 'string') {
                    return {
                        id: `${type.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        name: item.trim()
                    };
                }
                if (item && typeof item === 'object') {
                    const name = String(item.name || '').trim();
                    if (!name) return null;
                    return {
                        id: String(item.id || `${type.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
                        name
                    };
                }
                return null;
            })
            .filter(Boolean);
    });
}

function renderMasterDataLists() {
    renderMasterDataList('suppliers', appState.suppliers || []);
    renderMasterDataList('buyers', appState.buyers || []);
    renderMasterDataList('receivers', appState.receivers || []);
    renderMasterDataList('items', appState.items || []);
    renderMasterDataList('units', appState.units || []);
    renderMasterDataList('departments', appState.departments || []);
}

function renderMasterDataList(type, data) {
    const meta = MASTER_DATA_FIELD_MAP[type];
    const listEl = meta ? el(meta.listId) : null;
    if (!listEl) return;

    // Use raw data order to support manual reordering
    listEl.innerHTML = data.map((item, idx) => `
        <div class="master-item" draggable="true" data-id="${item.id}" data-type="${type}" data-index="${idx}">
            <div class="master-item-drag-handle" title="Drag to reorder">
                <i class="fas fa-grip-vertical"></i>
            </div>
            <span class="master-item-name">${item.name}</span>
            <div class="master-item-actions">
                <button class="btn-icon text-blue" onclick="editMasterData('${type}', '${item.id}')" title="Edit">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="btn-icon text-red" onclick="deleteMasterData('${type}', '${item.id}')" title="Delete">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
    `).join('');

    // Attach drag-and-drop handlers
    setupDragAndDrop(listEl, type);
}

function setupMasterDataNavigation() {
    qAll('.master-category-btn').forEach(btn => {
        btn.removeEventListener('click', handleMasterCategoryClick);
        btn.addEventListener('click', handleMasterCategoryClick);
    });

    // Restore last active master category
    const lastCategory = sessionStorage.getItem('erp_master_category');
    if (lastCategory) {
        const btn = q(`.master-category-btn[data-category="${lastCategory}"]`);
        if (btn) btn.click();
    }
}

function handleMasterCategoryClick(e) {
    const category = e.currentTarget.dataset.category;
    sessionStorage.setItem('erp_master_category', category);
    
    // Remove active from all buttons and contents
    qAll('.master-category-btn').forEach(b => b.classList.remove('active'));
    qAll('.master-category-content').forEach(c => c.classList.remove('active'));
    
    // Add active to clicked button and corresponding content
    e.currentTarget.classList.add('active');
    const content = q(`.master-category-content[data-content="${category}"]`);
    if (content) content.classList.add('active');
}

function updateCategoryBadges() {
    el('supplier-count').textContent = (appState.suppliers || []).length;
    el('buyer-count').textContent = (appState.buyers || []).length;
    el('receiver-count').textContent = (appState.receivers || []).length;
    el('item-count').textContent = (appState.items || []).length;
    el('unit-count').textContent = (appState.units || []).length;
    el('department-count').textContent = (appState.departments || []).length;
}

window.addMasterData = function(type) {
    const meta = MASTER_DATA_FIELD_MAP[type];
    if (!meta) return;
    const input = el(meta.inputId);
    if (!input || !input.value.trim()) {
        toast(`Please enter a ${meta.label} name`, 'error');
        return;
    }

    const name = input.value.trim();
    
    // Check for duplicates
    const array = appState[type] || [];
    if (array.some(item => item.name.toLowerCase() === name.toLowerCase())) {
        toast(`${name} already exists`, 'warning');
        return;
    }

    // Add new item
    const newItem = {
        id: `${type.slice(0, 3)}-${Date.now()}`,
        name: name
    };
    
    appState[type] = [...(appState[type] || []), newItem];
    input.value = '';
    
    renderMasterDataList(type, appState[type]);
    updateCategoryBadges();
    populateFormSelects();
    saveToLocal();
    toast(`${name} added successfully`);
};

window.deleteMasterData = function(type, id) {
    if (!MASTER_DATA_FIELD_MAP[type]) return;
    if (!confirm('Are you sure you want to delete this item?')) return;
    
    appState[type] = (appState[type] || []).filter(item => item.id !== id);
    renderMasterDataList(type, appState[type]);
    updateCategoryBadges();
    populateFormSelects();
    saveToLocal();
    toast('Item deleted successfully');
};

window.editMasterData = function(type, id) {
    const meta = MASTER_DATA_FIELD_MAP[type];
    if (!meta) return;
    const item = appState[type].find(i => i.id === id);
    if (!item) return;

    masterEditContext = { type, id, originalName: item.name };
    el('master-edit-label').textContent = `Edit ${meta.label} name`;
    el('master-edit-name').value = item.name;
    el('master-edit-modal').classList.remove('hidden');
    setTimeout(() => el('master-edit-name').focus(), 20);
};

window.closeMasterEditModal = function() {
    masterEditContext = null;
    el('master-edit-modal')?.classList.add('hidden');
    el('master-edit-form')?.reset();
};

el('master-edit-form')?.addEventListener('submit', e => {
    e.preventDefault();
    if (!masterEditContext) return;

    const { type, id, originalName } = masterEditContext;
    const newName = (el('master-edit-name')?.value || '').trim();
    if (!newName || newName === originalName) {
        closeMasterEditModal();
        return;
    }

    if (appState[type].some(i => i.id !== id && i.name.toLowerCase() === newName.toLowerCase())) {
        toast(`${newName} already exists`, 'warning');
        return;
    }

    const item = appState[type].find(i => i.id === id);
    if (!item) return;
    item.name = newName;

    renderMasterDataList(type, appState[type]);
    updateCategoryBadges();
    populateFormSelects();
    saveToLocal();
    closeMasterEditModal();
    toast('Item updated successfully');
});

el('master-edit-modal')?.addEventListener('click', e => {
    if (e.target.id === 'master-edit-modal') closeMasterEditModal();
});

// ─── DRAG AND DROP (MASTER DATA) ─────────────────────────────────────────────

let _dragSrcEl = null;
let _dragSrcType = null;

function setupDragAndDrop(listEl, type) {
    const items = listEl.querySelectorAll('.master-item[draggable="true"]');

    items.forEach(item => {
        item.addEventListener('dragstart', function (e) {
            _dragSrcEl = this;
            _dragSrcType = type;
            this.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', this.dataset.id);
        });

        item.addEventListener('dragend', function () {
            this.classList.remove('dragging');
            listEl.querySelectorAll('.master-item').forEach(i => i.classList.remove('drag-over'));
        });

        item.addEventListener('dragover', function (e) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            listEl.querySelectorAll('.master-item').forEach(i => i.classList.remove('drag-over'));
            if (this !== _dragSrcEl) this.classList.add('drag-over');
        });

        item.addEventListener('dragleave', function () {
            this.classList.remove('drag-over');
        });

        item.addEventListener('drop', function (e) {
            e.preventDefault();
            this.classList.remove('drag-over');
            if (_dragSrcEl === this || _dragSrcType !== type) return;

            const srcId = _dragSrcEl.dataset.id;
            const tgtId = this.dataset.id;

            const arr = appState[type] || [];
            const srcIdx = arr.findIndex(i => i.id === srcId);
            const tgtIdx = arr.findIndex(i => i.id === tgtId);
            if (srcIdx === -1 || tgtIdx === -1) return;

            // Reorder array in-place
            const [moved] = arr.splice(srcIdx, 1);
            arr.splice(tgtIdx, 0, moved);
            appState[type] = arr;

            renderMasterDataList(type, arr);
            populateFormSelects();
            saveToLocal();
            toast('✅ Order updated!');
        });
    });
}

// ─── QUICK-ADD FROM DROPDOWN ──────────────────────────────────────────────────

let _quickAddContext = null; // { category, selectId }


const SELECT_CATEGORY_MAP = {
    'mrr-item': 'items',
    'mrr-buyer': 'buyers',
    'mrr-supplier': 'suppliers',
    'mrr-receiver': 'receivers',
    'mrr-unit': 'units'
};

const CATEGORY_LABEL_MAP = {
    items: 'Item Name',
    buyers: 'Buyer Name',
    suppliers: 'Supplier Name',
    receivers: 'Receiver',
    units: 'Unit'
};

window.openQuickAdd = function(category, selectId) {
    const label = CATEGORY_LABEL_MAP[category] || category;
    _quickAddContext = { category, selectId };
    el('quick-add-modal-title').innerHTML = `<i class="fas fa-plus-circle"></i> Add New ${label}`;
    el('quick-add-modal-label').textContent = label + ' Name';
    el('quick-add-name').value = '';
    el('quick-add-modal').classList.remove('hidden');
    setTimeout(() => el('quick-add-name').focus(), 50);
};

window.closeQuickAddModal = function() {
    _quickAddContext = null;
    el('quick-add-modal').classList.add('hidden');
    el('quick-add-name').value = '';
};

window.saveQuickAdd = function() {
    if (!_quickAddContext) return;
    const { category, selectId } = _quickAddContext;
    const name = (el('quick-add-name').value || '').trim();
    if (!name) {
        toast('Please enter a name.', 'error');
        el('quick-add-name').focus();
        return;
    }

    const arr = appState[category] || [];
    if (arr.some(i => i.name.toLowerCase() === name.toLowerCase())) {
        toast(`"${name}" already exists!`, 'warning');
        return;
    }

    const newItem = { id: `${category.slice(0,3)}-${Date.now()}`, name };
    appState[category] = [...arr, newItem];

    renderMasterDataList(category, appState[category]);
    updateCategoryBadges();
    populateFormSelects();
    saveToLocal();

    // Auto-select the newly added item in the originating dropdown
    const select = el(selectId);
    if (select) select.value = name;

    closeQuickAddModal();
    toast(`✅ "${name}" added and selected!`);
};

// Close quick-add when clicking backdrop
el('quick-add-modal')?.addEventListener('click', e => {
    if (e.target.id === 'quick-add-modal') closeQuickAddModal();
});

// Allow Enter key to save
el('quick-add-name')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); saveQuickAdd(); }
});

function populateFormSelects() {
    normalizeMasterDataState();
    // Populate MRR Entry form selects
    populateSelect('mrr-item', appState.items || [], null, 'items');
    populateSelect('mrr-buyer', appState.buyers || [], null, 'buyers');
    populateSelect('mrr-supplier', appState.suppliers || [], null, 'suppliers');
    populateSelect('mrr-receiver', appState.receivers || [], null, 'receivers');
    populateSelect('edit-item', appState.items || []);
    populateSelect('edit-buyer', appState.buyers || []);
    populateSelect('edit-supplier', appState.suppliers || []);
    populateSelect('edit-receiver', appState.receivers || []);
    populateSelect('mrr-unit', appState.units || [], 'Unit', 'units');
    populateSelect('edit-unit', appState.units || [], 'Unit');
    populateDepartmentSelect();
}

function populateSelect(selectId, dataArray, placeholderLabel = null, category = null) {
    const select = el(selectId);
    if (!select) return;

    const currentValue = select.value;

    // Sort alphabetically
    const sorted = [...dataArray].sort((a, b) => a.name.localeCompare(b.name));
    const options = sorted.map(item => `<option value="${item.name}">${item.name}</option>`).join('');

    const derivedLabel = placeholderLabel || selectId.split('-').slice(1).join(' ');
    const addNewOption = category
        ? `<option value="__add_new__" class="add-new-option">➕ Add New ${CATEGORY_LABEL_MAP[category] || derivedLabel}...</option>`
        : '';

    select.innerHTML = `<option value="">-- Select ${derivedLabel} --</option>${options}${addNewOption}`;
    select.value = currentValue;
    if (currentValue && !sorted.some(item => item.name === currentValue)) {
        select.value = '';
    }

    // Wire up Add New listener (idempotent via dataset flag)
    if (category && !select.dataset.quickAddBound) {
        select.dataset.quickAddBound = 'true';
        select.addEventListener('change', function () {
            if (this.value === '__add_new__') {
                this.value = currentValue || '';
                openQuickAdd(SELECT_CATEGORY_MAP[selectId] || category, selectId);
            }
        });
    }
}

function populateDepartmentSelect() {
    const deptSelect = el('mrr-department');
    if (!deptSelect) return;
    
    const departments = appState.departments || [];
    const isAdmin = currentUser.role === 'master' || currentUser.role === 'admin';
    const userDept = currentUser.department || 'Label';
    
    if (isAdmin) {
        // Admin/Master can select any department
        const options = departments.map(dept => `<option value="${dept.name}">${dept.name}</option>`).join('');
        deptSelect.innerHTML = `<option value="">-- Select Department --</option>${options}`;
        deptSelect.value = userDept;
        deptSelect.disabled = false;
    } else {
        // Regular users see only their department
        deptSelect.innerHTML = `<option value="${userDept}">${userDept}</option>`;
        deptSelect.value = userDept;
        deptSelect.disabled = true;
    }
}

el('btn-save-settings').addEventListener('click', () => {
    appState.config.appName = el('set-app-name').value;
    appState.config.logoUrl = el('set-logo-url').value;
    appState.config.backupTime = el('set-backup-time').value;
    const active = q('.theme-opt.active');
    if (active) appState.config.theme = active.dataset.theme;
    saveToLocal();
    applyConfig();
    toast('Settings saved locally.');
});

qAll('.theme-opt').forEach(btn => {
    btn.addEventListener('click', () => {
        qAll('.theme-opt').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.body.className = btn.dataset.theme;
    });
});

function applyConfig() {
    const c = appState.config;
    document.body.className = c.theme;
    el('app-name').textContent = c.appName;
    el('app-logo').src = c.logoUrl;
    document.title = c.appName;
}

// ─── USER MANAGEMENT ─────────────────────────────────────────────────────────

function renderUserList() {
    const list = el('user-list');
    if (!list) return;
    list.innerHTML = '';

    const search = (el('user-search')?.value || '').toLowerCase();

    appState.users.forEach(u => {
        const haystack = [u.username, u.role, u.fullName, u.displayName, u.bio].join(' ').toLowerCase();
        if (search && !haystack.includes(search)) return;

        const isMasterAccount = u.id === 1 || u.role === 'master';
        const isAdminAccount = u.role === 'admin';

        let canDelete = false;
        let canReset = false;

        if (currentUser.role === 'master' && !isMasterAccount) {
            canDelete = true;
            canReset = true;
        } else if (currentUser.role === 'admin' && u.role === 'user') {
            canDelete = true;
            canReset = true;
        }

        const d = document.createElement('div');
        d.className = 'user-row';
        d.innerHTML = `
            <div class="user-info">
                <div class="user-avatar">${getAvatarInnerMarkup(u)}</div>
                <div class="user-details">
                    <span class="user-name">${escapeHtml(getUserDisplayName(u))}</span>
                    <span class="user-role-badge">${u.role}</span>
                    ${u.department ? `<span class="user-dept-badge" style="font-size: 0.75rem; opacity: 0.7;">${u.department}</span>` : ''}
                </div>
            </div>
            <div class="user-actions">
                <input
                    type="number"
                    min="1"
                    step="1"
                    value="${Number(u.nextMrrNo || appState.next_mrr_no || DEFAULTS.next_mrr_no)}"
                    onchange="setUserNextMrrNo(${u.id}, this.value)"
                    title="Set next MRR No for this user"
                    style="width: 120px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg-tertiary); color: var(--text-primary);"
                />
                ${canReset ? `<button class="btn-icon" title="Reset to 12345" onclick="resetUserPass(${u.id})"><i class="fas fa-key"></i></button>` : ''}
                ${canDelete ? `<button class="btn-icon delete" title="Delete User" onclick="delUser(${u.id})"><i class="fas fa-trash"></i></button>` : ''}
                ${!canDelete && !canReset ? `<span class="badge ${isMasterAccount ? 'blue' : 'gray'}">${isMasterAccount ? 'System' : 'Protected'}</span>` : ''}
            </div>`;
        list.appendChild(d);
    });
}

window.filterUserList = function() {
    renderUserList();
};

window.changeMyPass = async function () {
    const cur = el('cur-pass').value.trim();
    const next = el('new-pass').value.trim();
    if (!cur || !next) { toast('Both fields required.', 'error'); return; }

    const curHash = await sha256(cur);
    if (curHash !== currentUser.password) {
        toast('Current password incorrect.', 'error'); return;
    }

    const user = appState.users.find(u => u.username === currentUser.username);
    user.password = await sha256(next);
    currentUser.password = user.password;

    saveToLocal();
    el('cur-pass').value = '';
    el('new-pass').value = '';
    toast('🚀 Password updated successfully.');
};

window.resetUserPass = async function (id) {
    const u = appState.users.find(x => x.id === id);
    if (!u) return;
    if (!confirm(`Reset password for ${u.username} to "12345"?`)) return;

    u.password = await sha256('12345');
    saveToLocal();
    toast(`🔑 Password for ${u.username} reset to 12345.`);
};

window.delUser = function (id) {
    if (!confirm('Delete this user?')) return;
    appState.users = appState.users.filter(u => u.id !== id);
    saveToLocal();
    renderUserList();
};

window.setUserNextMrrNo = function (id, value) {
    const user = appState.users.find(x => Number(x.id) === Number(id));
    const nextNo = Number(value);
    if (!user) return;

    if (!Number.isInteger(nextNo) || nextNo < 1) {
        toast('MRR No must be a positive whole number.', 'error');
        renderUserList();
        return;
    }

    user.nextMrrNo = nextNo;
    appState.next_mrr_no = Math.max(Number(appState.next_mrr_no || 0), nextNo);
    if (currentUser && Number(currentUser.id) === Number(id) && el('mrr-no')) {
        el('mrr-no').value = getCurrentUserNextMrrNo();
    }

    saveToLocal();
    toast(`Next MRR No for ${user.username} set to ${nextNo}.`);
};

el('btn-add-user')?.addEventListener('click', async () => {
    const u = el('new-username').value.trim();
    const p = el('new-password').value.trim();
    const d = el('new-department').value.trim();

    // Force "user" role for admin creators
    let r = el('new-role').value;
    if (currentUser.role === 'admin') r = 'user';

    if (!u || !p) { toast('Username and password required.', 'error'); return; }
    if (!d) { toast('Department is required.', 'error'); return; }
    if (appState.users.find(x => x.username.toLowerCase() === u.toLowerCase())) {
        toast('Username already exists.', 'error'); return;
    }
    appState.users.push({
        id: Date.now(),
        username: u,
        password: await sha256(p),
        role: r,
        department: d,
        fullName: '',
        displayName: u,
        bio: '',
        photoUrl: '',
        nextMrrNo: Number(appState.next_mrr_no || DEFAULTS.next_mrr_no),
        mrrCount: 0
    });
    saveToLocal();
    renderUserList();
    el('new-username').value = '';
    el('new-password').value = '';
    el('new-department').value = '';
    toast(`User "${u}" added with role "${r}" in department "${d}".`);
});

// ─── CSV ──────────────────────────────────────────────────────────────────────

el('btn-export-csv').addEventListener('click', () => {
    const monthFilter = el('log-month-filter')?.value || 'all';
    let dataToExport = appState.records;

    if (monthFilter !== 'all') {
        dataToExport = appState.records.filter(r => {
            const d = new Date(r.date);
            const m = isNaN(d) ? '' : d.toLocaleString('default', { month: 'long', year: 'numeric' });
            return m === monthFilter;
        });
    }

    if (!dataToExport.length) { toast('No data to export for selected month.', 'error'); return; }

    // Export only user-facing fields (remove internal fields).
    const formattedData = dataToExport.map(r => ({
        date: fmtDate(r.date),
        mrrNo: r.mrrNo || '',
        challan: r.challan || '',
        order: r.order || '',
        item: r.item || '',
        buyer: r.buyer || '',
        unit: r.unit || '',
        qty: r.qty ?? '',
        supplier: r.supplier || '',
        receiver: r.receiver || '',
        rack: r.rack || '',
        remarks: r.remarks || ''
    }));

    const csv = Papa.unparse(formattedData);
    const blob = new Blob([csv], { type: 'text/csv' });
    const now = new Date();
    const def = monthFilter === 'all'
        ? `All_Records_${now.getFullYear()}`
        : `${monthFilter.replace(/\s+/g, '_')}_Records`;

    const name = (prompt('Filename:', def) || def).trim();
    dlBlob(blob, name + '.csv');
});

el('btn-import-csv').addEventListener('click', () => el('csv-import-file').click());
el('csv-import-file').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    Papa.parse(file, {
        header: true, dynamicTyping: true, skipEmptyLines: true,
        complete: ({ data }) => {
            if (!data.length) { toast('No data found in file.', 'error'); return; }

            // Smart field mapper — handles both native format and user's CSV format
            const mapRecord = (row) => {
                // Helper: grab first matching key (case-insensitive, space/underscore tolerant)
                const get = (...keys) => {
                    for (const k of keys) {
                        const found = Object.keys(row).find(rk => rk.trim().toLowerCase().replace(/[\s_]+/g, '') === k.toLowerCase().replace(/[\s_]+/g, ''));
                        if (found !== undefined && row[found] !== undefined && row[found] !== null && row[found] !== '') return row[found];
                    }
                    return '';
                };

                return {
                    id: Date.now() + Math.random(),
                    date: get('date'),
                    mrrNo: String(get('mrrNo', 'mrr no', 'mrrno', 'mrr_no', 'mrr') || ''),
                    challan: String(get('challan', 'challan no', 'challanno', 'challan_no', 'challan n') || ''),
                    order: String(get('order', 'order no', 'orderno', 'order_no') || ''),
                    item: String(get('item', 'item name', 'itemname', 'item_name') || ''),
                    buyer: String(get('buyer', 'buyer name', 'buyername', 'buyer_name') || ''),
                    unit: String(get('unit') || 'PCS'),
                    qty: parseFloat(get('qty', 'quantity', 'qty') || 0),
                    supplier: String(get('supplier') || ''),
                    receiver: String(get('receiver') || ''),
                    rack: String(get('rack') || ''),
                    remarks: String(get('remarks') || ''),
                    createdBy: currentUser ? currentUser.username : 'import',
                    createdAt: new Date().toISOString()
                };
            };

            const mapped = data.map(mapRecord);

            // Ask if user wants to replace or append
            const hasHollow = appState.records.some(r => !r.item && !r.mrrNo);
            if (hasHollow) {
                if (confirm(`⚠️ You have ${appState.records.length} existing records that appear to be empty/invalid.\n\nClick OK to CLEAR all old records and import fresh ${mapped.length} records.\nClick Cancel to APPEND to existing records.`)) {
                    appState.records = mapped;
                } else {
                    appState.records.push(...mapped);
                }
            } else {
                appState.records.push(...mapped);
            }

            appState.next_mrr_no = Math.max(appState.next_mrr_no, ...mapped.map(r => (parseInt(r.mrrNo) || 0) + 1));
            saveToLocal();
            renderTable(el('log-search').value);
            updateDashboard();
            toast(`✅ Imported ${mapped.length} records successfully!`);
        }
    });
    e.target.value = '';
});

// ─── BACKUP ──────────────────────────────────────────────────────────────────

function doBackup() {
    dlBlob(
        new Blob([JSON.stringify(appState, null, 2)], { type: 'application/json' }),
        `backup_${new Date().toISOString().slice(0, 10)}.json`
    );
}

setInterval(() => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (hhmm === appState.config.backupTime) doBackup();
}, 60000);

// ─── EVENT WIRING ────────────────────────────────────────────────────────────

el('btn-connect-db').addEventListener('click', async () => {
    const btn = el('btn-connect-db');
    if (btn.dataset.mode === "recovery") {
        const cached = await getCachedHandle();
        if (cached) {
            await connectDatabase(cached);
            return;
        }
    }
    await connectDatabase();
});

el('btn-sync').addEventListener('click', () => flush(true)); // Manual Sync Button

el('btn-demo').addEventListener('click', function () {
    appState = JSON.parse(JSON.stringify(DEFAULTS));
    appState.records = JSON.parse(JSON.stringify(DEMO_RECORDS));
    appState.next_mrr_no = 1006;
    appState.users.push(
        { id: 2, username: "admin", password: "admin", role: "admin" },
        { id: 3, username: "user", password: "user", role: "user" }
    );
    normalizeUserProfiles();

    el('splash-screen').classList.add('hidden');
    el('login-screen').classList.remove('hidden');
    el('db-status').textContent = '🔬 Demo mode — changes won\'t be saved to disk.';
    applyConfig();
});

el('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const errEl = el('login-error');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Verifying…';
    errEl.classList.add('hidden');

    try {
        if (!await login(el('username').value, el('password').value)) {
            errEl.textContent = '❌ Invalid credentials. Please try again.';
            errEl.classList.remove('hidden');
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Login to System';
    }
});

el('btn-logout').addEventListener('click', logout);
el('profile-logout-btn')?.addEventListener('click', () => {
    closeProfileModal();
    logout();
});

el('btn-open-profile')?.addEventListener('click', () => {
    openProfileModal();
});

el('floating-add-mrr')?.addEventListener('click', () => {
    showView('mrr-entry');
    requestAnimationFrame(() => {
        el('mrr-challan')?.focus();
    });
});

qAll('.nav-link').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    showView(a.dataset.view);
}));

document.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    if (!matchesArrowNavigableField(active)) return;

    if (shouldKeepNativeArrowBehavior(active, e.key)) return;

    const nextField = getDirectionalFormField(active, e.key);
    if (!nextField) return;

    e.preventDefault();
    nextField.focus();
    if (typeof nextField.select === 'function' && isTextLikeField(nextField)) {
        nextField.select();
    }
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function el(id) { return document.getElementById(id); }
function q(sel) { return document.querySelector(sel); }
function qAll(sel) { return document.querySelectorAll(sel); }
function formatDateForInput(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function persistSession(user) {
    sessionStorage.setItem('erp_session', JSON.stringify({ id: user.id, username: user.username }));
}
function getUserFromSession(session) {
    if (!session) return null;
    if (session.id != null) {
        const byId = appState.users.find(u => String(u.id) === String(session.id));
        if (byId) return byId;
    }
    if (session.username) {
        return appState.users.find(u => u.username.toLowerCase() === session.username.toLowerCase()) || null;
    }
    return null;
}
function normalizeUserProfiles() {
    appState.users = (appState.users || []).map((user, index) => ({
        ...user,
        id: user.id ?? Date.now() + index,
        fullName: user.fullName || '',
        displayName: user.displayName || user.fullName || user.username,
        bio: user.bio || '',
        photoUrl: user.photoUrl || user.profilePic || '',
        nextMrrNo: Number.isFinite(Number(user.nextMrrNo)) && Number(user.nextMrrNo) > 0
            ? Math.floor(Number(user.nextMrrNo))
            : Number(DEFAULTS.next_mrr_no),
        mrrCount: Number.isFinite(Number(user.mrrCount)) && Number(user.mrrCount) >= 0
            ? Math.floor(Number(user.mrrCount))
            : 0
    }));
}
function getCurrentUserNextMrrNo() {
    const fallback = Number(appState.next_mrr_no || DEFAULTS.next_mrr_no);
    if (!currentUser) return fallback;
    const current = Number(currentUser.nextMrrNo);
    if (!Number.isFinite(current) || current < 1) {
        currentUser.nextMrrNo = fallback;
    }
    return Number(currentUser.nextMrrNo || fallback);
}
function getUserDisplayName(user) {
    return (user?.displayName || user?.fullName || user?.username || 'User').trim();
}
function getUserInitials(user) {
    const source = getUserDisplayName(user);
    const parts = source.split(/\s+/).filter(Boolean).slice(0, 2);
    if (!parts.length) return 'U';
    return parts.map(part => part[0]).join('').toUpperCase();
}
function getAvatarInnerMarkup(user) {
    if (user?.photoUrl) {
        return `<img src="${escapeHtml(user.photoUrl)}" alt="${escapeHtml(getUserDisplayName(user))}" class="avatar-image">`;
    }
    return escapeHtml(getUserInitials(user));
}
function renderAvatar(elId, user) {
    const avatar = el(elId);
    if (!avatar) return;
    avatar.innerHTML = getAvatarInnerMarkup(user);
}
function getPersistedMrrDate() {
    return localStorage.getItem(MRR_DATE_STORAGE_KEY);
}
function persistMrrDate(value) {
    if (!value) return;
    localStorage.setItem(MRR_DATE_STORAGE_KEY, value);
}
function escapeHtml(value = '') {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function matchesArrowNavigableField(node) {
    return node.matches('input, select, textarea');
}
function isTextLikeField(field) {
    return field.matches('input[type="text"], input[type="search"], input[type="url"], input[type="tel"], input[type="password"], input[type="email"], textarea');
}
function shouldKeepNativeArrowBehavior(field, key) {
    if (field.matches('select, input[type="date"], input[type="number"]')) return false;
    if (!isTextLikeField(field)) return false;

    const hasSelection = typeof field.selectionStart === 'number' &&
        typeof field.selectionEnd === 'number' &&
        field.selectionStart !== field.selectionEnd;
    if (hasSelection) return true;

    const caretStart = field.selectionStart ?? 0;
    const caretEnd = field.selectionEnd ?? 0;
    const valueLength = field.value?.length ?? 0;

    if (key === 'ArrowLeft') return caretStart > 0 || caretEnd > 0;
    if (key === 'ArrowRight') return caretEnd < valueLength;
    return false;
}
function getDirectionalFormField(currentField, key) {
    const form = currentField.closest('form');
    if (!form) return null;

    const fields = [...form.querySelectorAll('input, select, textarea')]
        .filter(field => field !== currentField)
        .filter(field => !field.disabled && field.type !== 'hidden' && !field.readOnly)
        .filter(isVisibleField);

    if (!fields.length) return null;

    const currentRect = currentField.getBoundingClientRect();
    const currentCenterX = currentRect.left + currentRect.width / 2;
    const currentCenterY = currentRect.top + currentRect.height / 2;

    let best = null;
    let bestScore = Infinity;

    fields.forEach(field => {
        const rect = field.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = centerX - currentCenterX;
        const dy = centerY - currentCenterY;

        let primaryDistance;
        let secondaryDistance;

        switch (key) {
            case 'ArrowRight':
                if (dx <= 8) return;
                primaryDistance = dx;
                secondaryDistance = Math.abs(dy);
                break;
            case 'ArrowLeft':
                if (dx >= -8) return;
                primaryDistance = Math.abs(dx);
                secondaryDistance = Math.abs(dy);
                break;
            case 'ArrowDown':
                if (dy <= 8) return;
                primaryDistance = dy;
                secondaryDistance = Math.abs(dx);
                break;
            case 'ArrowUp':
                if (dy >= -8) return;
                primaryDistance = Math.abs(dy);
                secondaryDistance = Math.abs(dx);
                break;
            default:
                return;
        }

        const score = primaryDistance + secondaryDistance * 2;
        if (score < bestScore) {
            bestScore = score;
            best = field;
        }
    });

    return best;
}
function isVisibleField(field) {
    const style = window.getComputedStyle(field);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = field.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}
function fmtDate(d) {
    try {
        const dt = new Date(d);
        if (isNaN(dt)) return d;
        return `${dt.getMonth() + 1}/${dt.getDate()}/${dt.getFullYear()}`;
    } catch { return d; }
}
function fmtDateTime(d) {
    try {
        const dt = new Date(d);
        if (isNaN(dt)) return d;
        const date = `${dt.getMonth() + 1}/${dt.getDate()}/${dt.getFullYear()}`;
        let hours = dt.getHours();
        const minutes = String(dt.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12;
        return `${date} ${hours}:${minutes} ${ampm}`;
    } catch { return d; }
}
function dlBlob(blob, fn) { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: fn }); a.click(); }

function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function setupUserUI() {
    const roleLabel = currentUser.role[0].toUpperCase() + currentUser.role.slice(1);
    el('current-username').textContent = getUserDisplayName(currentUser);
    el('current-role').textContent = `${roleLabel} Account`;
    el('topbar-display-name').textContent = getUserDisplayName(currentUser);
    el('topbar-username').textContent = `@${currentUser.username}`;
    renderAvatar('user-role-icon', currentUser);
    renderAvatar('topbar-profile-avatar', currentUser);

    const priv = currentUser.role === 'master' || currentUser.role === 'admin';
    el('nav-approvals').classList.toggle('hidden', !priv);
    el('admin-user-management').classList.toggle('hidden', currentUser.role !== 'master');
    updateBadge();
    updateFloatingMrrButton(sessionStorage.getItem('erp_current_view') || 'dashboard');
}

window.openProfileModal = function () {
    if (!currentUser) return;
    el('profile-full-name').value = currentUser.fullName || '';
    el('profile-display-name').value = currentUser.displayName || '';
    el('profile-username').value = currentUser.username || '';
    el('profile-bio').value = currentUser.bio || '';
    el('profile-img-url').value = currentUser.photoUrl || '';
    el('profile-next-mrr-no').value = getCurrentUserNextMrrNo();
    updateProfilePreview();
    el('profile-modal').classList.remove('hidden');
};

window.closeProfileModal = function () {
    el('profile-modal').classList.add('hidden');
};

window.updateProfilePreview = function () {
    const fullName = el('profile-full-name')?.value.trim();
    const displayName = el('profile-display-name')?.value.trim();
    const username = el('profile-username')?.value.trim() || currentUser?.username || 'user';
    const photoUrl = el('profile-img-url')?.value.trim();
    const previewUser = {
        fullName,
        displayName: displayName || fullName || username,
        username,
        photoUrl
    };

    el('profile-preview-name').textContent = getUserDisplayName(previewUser);
    el('profile-preview-handle').textContent = `@${username}`;

    const img = el('profile-preview-img');
    const initial = el('profile-preview-initial');
    if (photoUrl) {
        img.src = photoUrl;
        img.style.display = 'block';
        initial.classList.add('hidden');
    } else {
        img.removeAttribute('src');
        img.style.display = 'none';
        initial.classList.remove('hidden');
        initial.textContent = getUserInitials(previewUser);
    }
};

window.saveProfile = function (event) {
    event.preventDefault();
    if (!currentUser) return;

    const fullName = el('profile-full-name').value.trim();
    const displayName = el('profile-display-name').value.trim();
    const username = el('profile-username').value.trim();
    const bio = el('profile-bio').value.trim();
    const photoUrl = el('profile-img-url').value.trim();
    const nextMrrNoRaw = el('profile-next-mrr-no').value.trim();
    const nextMrrNo = Number(nextMrrNoRaw);

    if (!username) {
        toast('Username is required.', 'error');
        return;
    }
    if (!nextMrrNoRaw || !Number.isInteger(nextMrrNo) || nextMrrNo < 1) {
        toast('My Next MRR No must be a positive whole number.', 'error');
        return;
    }

    const conflict = appState.users.find(user =>
        user.id !== currentUser.id && user.username.toLowerCase() === username.toLowerCase()
    );
    if (conflict) {
        toast('That username is already in use.', 'error');
        return;
    }

    currentUser.fullName = fullName;
    currentUser.displayName = displayName || fullName || username;
    currentUser.username = username;
    currentUser.bio = bio;
    currentUser.photoUrl = photoUrl;
    currentUser.nextMrrNo = nextMrrNo;
    currentUser.mrrCount = Number(currentUser.mrrCount || 0);

    persistSession(currentUser);
    setupUserUI();
    renderUserList();
    saveToLocal();
    if (el('mrr-no')) el('mrr-no').value = getCurrentUserNextMrrNo();
    closeProfileModal();
    toast('Profile updated successfully.');
};

el('profile-modal')?.addEventListener('click', e => {
    if (e.target.id === 'profile-modal') closeProfileModal();
});

['profile-full-name', 'profile-display-name', 'profile-username', 'profile-img-url']
    .forEach(id => el(id)?.addEventListener('input', updateProfilePreview));

function updateFloatingMrrButton(activeView) {
    const btn = el('floating-add-mrr');
    if (!btn) return;

    const shouldShow = !!currentUser && can('create');
    btn.classList.toggle('hidden', !shouldShow);
    btn.classList.toggle('with-settings-offset', shouldShow && activeView === 'settings');
}

function updateBadge() {
    const n = appState.pending_approvals.length;
    const b = el('approvals-count');
    if (b) { b.textContent = n; b.style.display = n ? 'inline' : 'none'; }
}

// ─── CLEAR INPUTS ────────────────────────────────────────────────────────────

window.clearInput = function (id) {
    const input = el(id);
    if (input) {
        input.value = '';
        input.focus();
        // Trigger input event if needed for listeners
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }
};

// ─── REPORTING ───────────────────────────────────────────────────────────────

function renderReports() {
    const tbody = el('report-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const reportData = getGroupedReportData();
    const rows = sortReportData(Object.values(reportData));

    // Update filter options (populate unique months)
    updateReportMonthFilter();

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-secondary)">No data available for reports</td></tr>';
        return;
    }

    rows.forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${r.monthYear}</td>
            <td><strong>${r.item}</strong></td>
            <td>${r.qty.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
            <td>${r.unit}</td>
            <td>${r.count}</td>
        `;
        tbody.appendChild(tr);
    });
}

function getGroupedReportData() {
    const filter = el('report-month-filter')?.value || 'all';
    const reportData = {};
    appState.records.forEach(r => {
        const date = new Date(r.date);
        if (isNaN(date)) return;
        const monthYear = date.toLocaleString('default', { month: 'long', year: 'numeric' });

        if (filter !== 'all' && monthYear !== filter) return;

        const itemKey = `${monthYear}_${r.item}`;
        if (!reportData[itemKey]) {
            reportData[itemKey] = {
                monthYear: monthYear,
                item: r.item || 'Unknown',
                qty: 0,
                unit: r.unit || '-',
                count: 0
            };
        }
        reportData[itemKey].qty += (parseFloat(r.qty) || 0);
        reportData[itemKey].count++;
    });
    return reportData;
}

function updateReportMonthFilter() {
    const filterEl = el('report-month-filter');
    if (!filterEl) return;
    const currentVal = filterEl.value;

    // Get unique months from ALL records
    const months = [...new Set(appState.records.map(r => {
        const d = new Date(r.date);
        return isNaN(d) ? null : d.toLocaleString('default', { month: 'long', year: 'numeric' });
    }))].filter(m => m).sort((a, b) => new Date(b) - new Date(a));

    filterEl.innerHTML = '<option value="all">All Months</option>';
    months.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        filterEl.appendChild(opt);
    });

    filterEl.value = currentVal;
    if (filterEl.selectedIndex === -1) filterEl.value = 'all';
}

el('report-month-filter')?.addEventListener('change', renderReports);

function sortReportData(rows) {
    const col = reportSort.column;
    const dir = reportSort.dir === 'asc' ? 1 : -1;

    return rows.sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        if (col === 'monthYear') {
            valA = new Date(a.monthYear);
            valB = new Date(b.monthYear);
        } else if (typeof valA === 'string') {
            valA = valA.toLowerCase();
            valB = valB.toLowerCase();
        }

        if (valA < valB) return -1 * dir;
        if (valA > valB) return 1 * dir;
        return 0;
    });
}

window.sortReports = function (col) {
    if (reportSort.column === col) {
        reportSort.dir = reportSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
        reportSort.column = col;
        reportSort.dir = 'desc'; // Default to desc for new column
    }
    renderReports();
};

function exportReportCSV() {
    const reportData = getGroupedReportData();
    const rows = sortReportData(Object.values(reportData)).map(r => ({
        'Month Year': r.monthYear,
        'Item Name': r.item,
        'Total Quantity': r.qty,
        'Unit': r.unit,
        'Transaction Count': r.count
    }));

    if (!rows.length) { toast('No data to export.', 'error'); return; }

    const filter = el('report-month-filter')?.value || 'all';
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv' });

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const filterStr = filter === 'all' ? 'All_Months' : filter.replace(/\s+/g, '_');
    const def = `Summary_Report_${filterStr}_${dateStr}`;

    const name = (prompt('Filename:', def) || def).trim();
    dlBlob(blob, name + '.csv');
    toast('✅ Report downloaded successfully.');
}

el('btn-export-report')?.addEventListener('click', exportReportCSV);

let _toastTimer;
function toast(msg, type = 'success') {
    let t = el('toast-msg');
    if (!t) {
        t = document.createElement('div');
        t.id = 'toast-msg';
        document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = `toast toast-${type} show`;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ─── REALTIME CLOCK ──────────────────────────────────────────────────────────
function updateClock() {
    const clock = el('digital-clock');
    if (!clock) return;
    const now = new Date();
    clock.textContent = now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    });
}
setInterval(updateClock, 1000);
updateClock();
