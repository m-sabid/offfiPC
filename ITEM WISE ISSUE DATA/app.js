/**
 * NexGen ERP - Vanilla JS Core Application
 * Garment Management System | No Server Required
 * Version 2.0 - Enhanced & Debugged
 */

// ========== CONFIGURATION ==========
const STORAGE_KEY = 'nexgen_erp_data';
const DEFAULTS = {
    users: [{ id: 'admin', password: 'admin', name: 'Super Admin', role: 'admin', department: 'ADMIN' }],
    items: [],
    issues: [],
    departments: ["LABEL", "FABRIC", "TRIMS", "FINISHING", "PACKING"]
};

// ========== GLOBAL STATE ==========
let state = { ...DEFAULTS };
let currentUser = JSON.parse(sessionStorage.getItem('nexgen_session')) || null;
let currentTheme = localStorage.getItem('nexgen_theme') || 'blue';
let isDarkMode = localStorage.getItem('nexgen_dark') === 'true';
let fileHandle = null;
let trendChart, deptChart;
let isSavingInProgress = false;
let pendingSave = false;

// ========== INDEXEDDB FOR HANDLE PERSISTENCE ==========
const DB_NAME = 'NexGenDB';
const STORE_NAME = 'Handles';

async function storeHandle(handle) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const request = store.put(handle, 'data_json_handle');
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

async function getStoredHandle() {
    try {
        const db = await openDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.get('data_json_handle');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    } catch (e) {
        console.warn('IDB Get Error:', e);
        return null;
    }
}

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// ========== SVG ICON LIBRARY (INLINE) ==========
const ICONS = {
    edit: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
    delete: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`,
    key: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3m-3-3l-4-4"></path></svg>`,
    chevron: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`,
    alert: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`
};

// ========== NOTIFICATION SYSTEM ==========
function showNotification(msg, type = 'info') {
    const container = document.getElementById('notif-container');
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;
    notif.innerHTML = `<span>${msg}</span><button onclick="this.parentElement.remove()" style="background:none;border:none;color:inherit;cursor:pointer;font-size:1.2rem;">&times;</button>`;
    container.appendChild(notif);
    setTimeout(() => notif.classList.add('show'), 10);
    setTimeout(() => {
        notif.classList.remove('show');
        setTimeout(() => notif.remove(), 300);
    }, 4000);
}

// ========== DATA PERSISTENCE ==========
async function connectDatabase() {
    if (!window.showOpenFilePicker) {
        showNotification('Browser does not support File System API. Use Chrome/Edge.', 'error');
        return;
    }

    let handle;
    try {
        const stored = await getStoredHandle();
        if (stored && typeof stored.requestPermission === 'function') {
            // If we have a stored handle, try to just request permission (requires user gesture)
            if (await stored.requestPermission({ mode: 'readwrite' }) === 'granted') {
                handle = stored;
            }
        }

        if (!handle) {
            [handle] = await window.showOpenFilePicker({
                types: [{ description: 'JSON File', accept: { 'application/json': ['.json'] } }],
                multiple: false
            });
        }
        
        const file = await handle.getFile();
        const content = await file.text();
        const data = JSON.parse(content);
        
        if (!data.users || !Array.isArray(data.items) || !Array.isArray(data.issues)) {
            throw new Error('Invalid data structure');
        }
        
        state = { ...DEFAULTS, ...data };
        fileHandle = handle;
        
        // Persist the handle for next reload
        await storeHandle(handle);
        
        const statusEl = document.getElementById('db-status-indicator');
        if (statusEl) {
            statusEl.innerHTML = '<span class="badge badge-success">● Connected to data.json</span>';
        }
        
        const btn = document.getElementById('btn-connect-login');
        if (btn) {
            btn.innerHTML = '✅ data.json Connected!';
            btn.style.color = "#22c55e";
            btn.disabled = true;
        }

        updateDashboard();
        renderInventory();
        renderIssues();
        
        showNotification('✅ Database connected and synced!', 'success');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
        console.error('Connection error:', err);
        showNotification('Error: ' + (err.message || 'Failed to connect'), 'error');
        fileHandle = null;
    }
}

async function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        console.error('LocalStorage save failed:', e);
    }

    if (fileHandle) {
        if (isSavingInProgress) {
            pendingSave = true;
            return;
        }

        isSavingInProgress = true;
        try {
            const writable = await fileHandle.createWritable();
            const content = JSON.stringify(state, null, 2);
            await writable.write(content);
            await writable.close();
            console.log('%c✅ Database updated: data.json', 'color:#22c55e;font-weight:bold');
        } catch (err) {
            console.error('File save failed:', err);
            if (err.name === 'NotAllowedError') {
                // Try one more time to request permission if we are in a gesture
                showNotification('❌ Permission lost. Click the connect button again.', 'error');
                fileHandle = null;
                const statusEl = document.getElementById('db-status-indicator');
                if (statusEl) {
                    statusEl.innerHTML = '<span class="badge" style="background: rgba(239, 68, 68, 0.1); color: #f87171;">● Not Connected (Access Lost)</span>';
                }
            } else {
                showNotification('❌ Save failed: ' + err.message, 'error');
            }
        } finally {
            isSavingInProgress = false;
            if (pendingSave) {
                pendingSave = false;
                setTimeout(() => saveState(), 100);
            }
        }
    }
}

function exportDatabase() {
    try {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state, null, 2));
        const link = document.createElement('a');
        link.setAttribute("href", dataStr);
        link.setAttribute("download", `NexGen_Database_${new Date().toISOString().split('T')[0]}.json`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showNotification('Database exported successfully', 'success');
    } catch (e) {
        showNotification('Export failed: ' + e.message, 'error');
    }
}

function importDatabase(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const importedData = JSON.parse(e.target.result);
            if (!importedData.users || !Array.isArray(importedData.items)) {
                throw new Error('Invalid JSON structure');
            }
            state = { ...DEFAULTS, ...importedData };
            saveState();
            location.reload();
        } catch (err) {
            showNotification('Invalid JSON: ' + err.message, 'error');
        }
    };
    reader.onerror = () => showNotification('Failed to read file', 'error');
    reader.readAsText(file);
}

// ========== CSV OPERATIONS ==========
function exportCSV() {
    try {
        const items = getFilteredItems();
        let csv = "Date,Type,Req_No,Line_No,Buyer,Style,PO,Color,Dept,Size,Qty\n";

        items.forEach(item => {
            Object.keys(item.sizes).forEach(size => {
                const sData = item.sizes[size];
                const row = [
                    new Date(item.timestamp).toLocaleDateString(),
                    "RECEIVE",
                    item.mrrNo || 'N/A',
                    item.supplier || 'N/A',
                    item.buyer,
                    item.style,
                    item.po,
                    item.color,
                    item.department,
                    size,
                    sData.receive
                ];
                csv += row.map(f => `"${f}"`).join(",") + "\n";
            });
        });

        const issues = state.issues.filter(iss => currentUser.role === 'admin' || iss.department === currentUser.department);
        issues.forEach(iss => {
            const item = state.items.find(i => i.id === iss.itemId);
            if (!item) return;
            Object.keys(iss.sizeWiseQty).forEach(size => {
                const qty = iss.sizeWiseQty[size];
                const row = [
                    iss.date,
                    "ISSUE",
                    iss.reqNo,
                    iss.lineNo,
                    item.buyer,
                    iss.style,
                    iss.po,
                    item.color,
                    iss.department,
                    size,
                    qty
                ];
                csv += row.map(f => `"${f}"`).join(",") + "\n";
            });
        });

        downloadCSV(csv, `Master_Ledger_${new Date().toISOString().split('T')[0]}.csv`);
        showNotification('Master Ledger exported successfully', 'success');
    } catch (e) {
        showNotification('Export failed: ' + e.message, 'error');
    }
}

function exportIssuesCSV() {
    try {
        const issues = state.issues.filter(iss => currentUser.role === 'admin' || iss.department === currentUser.department);
        let csv = "Date,Req_No,Line_No,Style,PO,Color,Dept,Size,Issued_Qty\n";

        issues.forEach(iss => {
            const item = state.items.find(i => i.id === iss.itemId);
            if (!item) return;
            Object.keys(iss.sizeWiseQty).forEach(size => {
                const qty = iss.sizeWiseQty[size];
                const row = [
                    iss.date,
                    iss.reqNo,
                    iss.lineNo,
                    iss.style,
                    iss.po,
                    item.color,
                    iss.department,
                    size,
                    qty
                ];
                csv += row.map(f => `"${f}"`).join(",") + "\n";
            });
        });

        downloadCSV(csv, `Issue_Log_${new Date().toISOString().split('T')[0]}.csv`);
        showNotification('Issue log exported successfully', 'success');
    } catch (e) {
        showNotification('Export failed: ' + e.message, 'error');
    }
}

function downloadCSV(csv, filename) {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function importCSV(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const text = e.target.result;
            const lines = text.split('\n').filter(line => line.trim());
            if (lines.length < 2) throw new Error('CSV is empty');

            const headers = parseCSVLine(lines[0]);
            const requiredFields = ['Buyer', 'Style', 'PO', 'Color', 'Dept', 'Size', 'Receive'];
            
            const missingFields = requiredFields.filter(f => !headers.includes(f));
            if (missingFields.length > 0) {
                throw new Error(`Missing columns: ${missingFields.join(', ')}`);
            }

            const importedItems = {};
            let rowCount = 0;

            for (let i = 1; i < lines.length; i++) {
                const values = parseCSVLine(lines[i]);
                if (values.length < 4) continue;

                const buyer = values[headers.indexOf('Buyer')];
                const style = values[headers.indexOf('Style')];
                const po = values[headers.indexOf('PO')];
                const color = values[headers.indexOf('Color')] || 'N/A';
                const dept = values[headers.indexOf('Dept')];
                const size = values[headers.indexOf('Size')];
                const receive = parseInt(values[headers.indexOf('Receive')]) || 0;

                if (!buyer || !style || !po || !size) continue;

                const key = `${style}-${po}-${color}`;
                if (!importedItems[key]) {
                    importedItems[key] = {
                        id: 'item_' + Date.now() + i,
                        buyer, style, po, color, department: dept,
                        sizes: {},
                        timestamp: new Date().toISOString()
                    };
                }

                importedItems[key].sizes[size] = {
                    order: receive,
                    receive: receive,
                    packet: receive,
                    actual: receive
                };
                rowCount++;
            }

            const newItems = Object.values(importedItems);
            if (newItems.length > 0) {
                state.items.push(...newItems);
                saveState();
                renderInventory();
                updateDashboard();
                showNotification(`✅ Imported ${newItems.length} items with ${rowCount} size records`, 'success');
            } else {
                showNotification('No valid data found in CSV', 'warning');
            }
        } catch (err) {
            showNotification('CSV Import Error: ' + err.message, 'error');
        }
    };
    reader.onerror = () => showNotification('Failed to read file', 'error');
    reader.readAsText(file);
}

function parseCSVLine(line) {
    const result = [];
    let current = '';
    let insideQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            insideQuotes = !insideQuotes;
        } else if (char === ',' && !insideQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current.trim());
    return result;
}

function downloadCSVTemplate() {
    const csv = "Buyer,Style,PO,Color,Dept,Size,Order,Receive,Packet,Actual\nSample,STY-001,PO-001,Black,LABEL,S,100,100,100,100\n";
    downloadCSV(csv, "Inventory_Template.csv");
    showNotification('Template downloaded', 'success');
}

// ========== CHARTS ==========
function initCharts() {
    if (typeof Chart === 'undefined') return;
    
    const trendCtx = document.getElementById('trendChart')?.getContext('2d');
    const deptCtx = document.getElementById('deptChart')?.getContext('2d');
    if (!trendCtx || !deptCtx) return;

    if (trendChart instanceof Chart) trendChart.destroy();
    if (deptChart instanceof Chart) deptChart.destroy();

    try {
        Chart.defaults.color = '#94a3b8';
        Chart.defaults.font.family = "'Inter', sans-serif";

        trendChart = new Chart(trendCtx, {
            type: 'bar',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                    x: { grid: { display: false } }
                }
            }
        });

        deptChart = new Chart(deptCtx, {
            type: 'doughnut',
            data: { labels: [], datasets: [] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                cutout: '70%'
            }
        });
    } catch (e) {
        console.warn('Chart initialization failed:', e);
    }
}

function updateDashboardCharts() {
    if (typeof Chart === 'undefined' || !trendChart || !deptChart) return;

    try {
        const filteredItems = getFilteredItems();
        const labels = filteredItems.slice(-5).map(i => i.style.substring(0, 10));
        const recvData = filteredItems.slice(-5).map(i => Object.values(i.sizes).reduce((s, q) => s + q.receive, 0));
        const issueData = filteredItems.slice(-5).map(i => 
            state.issues.filter(iss => iss.itemId === i.id).reduce((s, q) => s + q.totalQty, 0)
        );

        trendChart.data.labels = labels;
        trendChart.data.datasets = [
            { label: 'Received', data: recvData, backgroundColor: '#3b82f6', borderRadius: 6 },
            { label: 'Issued', data: issueData, backgroundColor: '#ef4444', borderRadius: 6 }
        ];
        trendChart.update();

        const deptCounts = {};
        state.issues.forEach(iss => {
            deptCounts[iss.department] = (deptCounts[iss.department] || 0) + iss.totalQty;
        });

        const deptColors = ['#3b82f6', '#a855f7', '#22c55e', '#f97316', '#ec4899'];
        deptChart.data.labels = Object.keys(deptCounts);
        deptChart.data.datasets = [{
            data: Object.values(deptCounts),
            backgroundColor: deptColors.slice(0, Object.keys(deptCounts).length),
            borderWidth: 0
        }];
        deptChart.update();
    } catch (e) {
        console.warn('Chart update failed:', e);
    }
}

// ========== AUTHENTICATION ==========
const loginForm = document.getElementById('login-form');
const authPage = document.getElementById('auth-page');
const appContainer = document.getElementById('app');

loginForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    const user = state.users.find(u => u.id === username && u.password === password);
    
    if (user) {
        currentUser = user;
        sessionStorage.setItem('nexgen_session', JSON.stringify(user));
        initApp();
        showNotification('Welcome, ' + user.name, 'success');
    } else {
        showNotification('Invalid credentials', 'error');
        document.getElementById('password').value = '';
    }
});

document.getElementById('logout-btn')?.addEventListener('click', () => {
    currentUser = null;
    sessionStorage.removeItem('nexgen_session');
    location.reload();
});

// ========== NAVIGATION ==========
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => switchView(item.getAttribute('data-view')));
});

function switchView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.style.display = 'none');
    const targetView = document.getElementById('view-' + viewId);
    if (targetView) targetView.style.display = 'block';
    
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    document.querySelector(`.nav-item[data-view="${viewId}"]`)?.classList.add('active');
    
    sessionStorage.setItem('nexgen_current_view', viewId);
    
    if (viewId === 'dashboard') updateDashboard();
    if (viewId === 'inventory') renderInventory();
    if (viewId === 'issues') renderIssues();
    if (viewId === 'admin') renderUsers();
}

// ========== APP INITIALIZATION ==========
function initApp() {
    if (!currentUser) return;

    authPage.style.display = 'none';
    appContainer.classList.add('active');

    document.getElementById('user-display-name').textContent = currentUser.name;
    document.getElementById('user-role').textContent = `${currentUser.role.toUpperCase()} • ${currentUser.department}`;
    document.getElementById('user-initials').textContent = currentUser.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    document.getElementById('welcome-name').textContent = currentUser.name;

    const adminNav = document.getElementById('admin-nav');
    if (adminNav) adminNav.style.display = currentUser.role === 'admin' ? 'flex' : 'none';

    applyTheme(currentTheme, isDarkMode);

    populateSelect('item-dept', state.departments);
    populateSelect('user-dept', state.departments);

    const savedView = sessionStorage.getItem('nexgen_current_view') || 'dashboard';
    switchView(savedView);
    initCharts();
    if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ========== ITEM MANAGEMENT ==========
const itemForm = document.getElementById('item-form');
let editingItemId = null;

itemForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const sizes = {};
    document.querySelectorAll('.size-input-row').forEach(row => {
        const sizeName = row.querySelector('.size-name')?.value;
        if (sizeName) {
            sizes[sizeName] = {
                order: parseInt(row.querySelector('.qty-order')?.value) || 0,
                receive: parseInt(row.querySelector('.qty-receive')?.value) || 0,
                packet: parseInt(row.querySelector('.qty-packet')?.value) || 0,
                actual: parseInt(row.querySelector('.qty-actual')?.value) || 0
            };
        }
    });

    if (Object.keys(sizes).length === 0) {
        showNotification('Please add at least one size', 'error');
        return;
    }

    const newItem = {
        id: editingItemId || 'item_' + Date.now(),
        mrrNo: document.getElementById('item-mrr')?.value || '',
        supplier: document.getElementById('item-supplier')?.value || '',
        buyer: document.getElementById('item-buyer')?.value || '',
        style: document.getElementById('item-style')?.value || '',
        po: document.getElementById('item-po')?.value || '',
        color: document.getElementById('item-color')?.value || '',
        department: document.getElementById('item-dept')?.value || '',
        sizes: sizes,
        timestamp: new Date().toISOString()
    };

    if (!newItem.buyer || !newItem.style || !newItem.po) {
        showNotification('Please fill required fields', 'error');
        return;
    }

    if (editingItemId) {
        const index = state.items.findIndex(i => i.id === editingItemId);
        if (index >= 0) state.items[index] = newItem;
    } else {
        state.items.push(newItem);
    }

    saveState();
    renderInventory();
    updateDashboard();
    closeModal('item-modal');
    showNotification(editingItemId ? 'Item updated' : 'Item created', 'success');
    editingItemId = null;
});

function addSizeInputRow(data = null) {
    const container = document.getElementById('size-entry-grid');
    const row = document.createElement('div');
    row.className = 'size-input-group size-input-row';
    row.innerHTML = `
        <div class="size-header">
            <span>Size:</span>
            <input type="text" placeholder="S,M,L..." class="size-name" value="${data?.name || ''}">
        </div>
        <div class="size-qty-grid">
            <div class="qty-field">
                <label>Order</label>
                <input type="number" class="qty-order" value="${data?.order || 0}" min="0">
            </div>
            <div class="qty-field">
                <label>Recv</label>
                <input type="number" class="qty-receive" value="${data?.receive || 0}" min="0">
            </div>
            <div class="qty-field">
                <label>Pack</label>
                <input type="number" class="qty-packet" value="${data?.packet || 0}" min="0">
            </div>
            <div class="qty-field">
                <label>Act</label>
                <input type="number" class="qty-actual" value="${data?.actual || 0}" min="0">
            </div>
        </div>
        <button type="button" class="btn btn-ghost btn-delete" onclick="this.closest('.size-input-row').remove()">
            ${ICONS.delete}
        </button>
    `;
    container.insertBefore(row, document.getElementById('add-size-btn'));
}

document.getElementById('add-size-btn')?.addEventListener('click', () => addSizeInputRow());

document.getElementById('btn-bulk-add')?.addEventListener('click', () => {
    const input = document.getElementById('bulk-size-input')?.value?.trim();
    if (!input) return;

    let sizes = [];
    
    const rangeMatch = input.match(/^(\d+)-(\d+)([A-Za-z]*)$/);
    if (rangeMatch) {
        const start = parseInt(rangeMatch[1]);
        const end = parseInt(rangeMatch[2]);
        const suffix = rangeMatch[3] || '';
        for (let i = start; i <= end; i += 2) sizes.push(i + suffix);
    } else {
        sizes = input.split(',').map(s => s.trim()).filter(s => s);
    }

    if (sizes.length > 0) {
        sizes.forEach(s => addSizeInputRow({ name: s, order: 0, receive: 0, packet: 0, actual: 0 }));
        document.getElementById('bulk-size-input').value = '';
        showNotification(`Generated ${sizes.length} sizes`, 'success');
    } else {
        showNotification('Invalid format. Use: 28-38S or S,M,L', 'error');
    }
});

function applyBulkIssueQty() {
    const qtyInput = document.getElementById('bulk-issue-qty-input');
    const filterInput = document.getElementById('bulk-issue-filter-input');
    const qty = parseInt(qtyInput.value);
    const filterStr = filterInput.value.trim();
    
    if (isNaN(qty) || qty < 0) {
        showNotification('Please enter a valid quantity', 'warning');
        return;
    }

    let targetSizes = null;
    if (filterStr) {
        targetSizes = [];
        const parts = filterStr.split(',').map(p => p.trim()).filter(p => p);
        parts.forEach(part => {
            const rangeMatch = part.match(/^(\d+)-(\d+)([A-Za-z]*)$/);
            if (rangeMatch) {
                const start = parseInt(rangeMatch[1]);
                const end = parseInt(rangeMatch[2]);
                const suffix = rangeMatch[3] || '';
                // Standard size increments by 2, or 1 if start/end are consecutive? 
                // Let's use 2 as per the existing generation logic
                const step = (start % 2 === end % 2) ? 2 : 1;
                for (let i = start; i <= end; i += step) targetSizes.push(i + suffix);
            } else {
                targetSizes.push(part);
            }
        });
    }

    const inputs = document.querySelectorAll('.issue-qty-input');
    let appliedCount = 0;

    inputs.forEach(input => {
        const size = input.getAttribute('data-size');
        
        // If targetSizes exists, only apply if size matches
        if (targetSizes && !targetSizes.includes(size)) {
            return;
        }

        const max = parseInt(input.getAttribute('max')) || 0;
        const finalQty = Math.min(qty, max);
        input.value = finalQty;
        
        const group = input.closest('.size-input-group');
        if (group) {
            if (finalQty > 0) group.classList.add('has-value');
            else group.classList.remove('has-value');
        }
        appliedCount++;
    });

    if (appliedCount > 0) {
        const scope = targetSizes ? `to ${appliedCount} matching sizes` : `to all ${appliedCount} sizes`;
        showNotification(`Applied ${qty} units ${scope}`, 'success');
    } else if (targetSizes) {
        showNotification('No matching sizes found for filter', 'warning');
    }
}

// Add global listener for the bulk button after DOM load
document.addEventListener('click', (e) => {
    if (e.target.id === 'btn-apply-bulk-qty' || e.target.closest('#btn-apply-bulk-qty')) {
        applyBulkIssueQty();
        updateIssueTotalDisplay();
    }
});

// ========== UPDATE ISSUE TOTAL DISPLAY ==========
function updateIssueTotalDisplay() {
    const totalDisplay = document.getElementById('issue-total-value');
    if (!totalDisplay) return;
    
    let total = 0;
    document.querySelectorAll('.issue-qty-input').forEach(input => {
        const qty = parseInt(input.value) || 0;
        total += qty;
    });
    
    totalDisplay.textContent = total.toLocaleString();
    
    // Add animation when total changes
    const totalContainer = document.getElementById('issue-total-display');
    if (totalContainer) {
        totalContainer.style.animation = 'none';
        setTimeout(() => {
            totalContainer.style.animation = 'slideUp 0.3s ease-out';
        }, 10);
    }
}

// ========== ISSUE MANAGEMENT ==========
const issueForm = document.getElementById('issue-form');

issueForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const itemId = document.getElementById('issue-item-select')?.value;
    const item = state.items.find(i => i.id === itemId);
    
    if (!item) {
        showNotification('Please select an item', 'error');
        return;
    }
    
    const sizeWiseQty = {};
    let totalIssued = 0;
    
    document.querySelectorAll('.issue-qty-input').forEach(input => {
        const size = input.getAttribute('data-size');
        const qty = parseInt(input.value) || 0;
        const balance = calculateSizeBalance(item, size);
        
        if (qty > balance) {
            throw new Error(`Size ${size}: Cannot issue ${qty} when balance is ${balance}`);
        }
        
        if (qty > 0) {
            sizeWiseQty[size] = qty;
            totalIssued += qty;
        }
    });

    if (totalIssued === 0) {
        showNotification('Please enter at least one quantity', 'error');
        return;
    }

    const issue = {
        id: 'issue_' + Date.now(),
        reqNo: document.getElementById('issue-req')?.value || '',
        lineNo: document.getElementById('issue-line')?.value || '',
        itemId: itemId,
        style: item.style,
        po: item.po,
        department: currentUser.department,
        sizeWiseQty: sizeWiseQty,
        totalQty: totalIssued,
        date: new Date().toLocaleDateString(),
        status: 'active'
    };

    state.issues.push(issue);
    saveState();
    renderIssues();
    updateDashboard();
    closeModal('issue-modal');
    showNotification('Issue recorded successfully', 'success');
});

function populateIssueSizes() {
    const itemId = document.getElementById('issue-item-select')?.value;
    const container = document.getElementById('issue-size-grid');
    const bulkInput = document.getElementById('bulk-issue-qty-input');
    
    if (bulkInput) bulkInput.value = ''; // Reset bulk input
    container.innerHTML = '';
    updateIssueTotalDisplay();
    
    if (!itemId) return;
    
    const item = state.items.find(i => i.id === itemId);
    if (!item) return;

    Object.keys(item.sizes).forEach(size => {
        const balance = calculateSizeBalance(item, size);
        const group = document.createElement('div');
        group.className = 'size-input-group';
        group.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 0.75rem;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div>
                        <div style="font-weight:800; color:var(--text); font-size:1rem; letter-spacing:-0.01em;">${size}</div>
                        <div style="font-size: 0.7rem; color: var(--text-light); font-weight: 600; text-transform: uppercase; margin-top: 2px;">
                            Available: <span style="color: ${balance < 10 ? 'var(--danger)' : 'var(--success)'};">${balance} units</span>
                        </div>
                    </div>
                    <div style="background: rgba(59, 130, 246, 0.1); padding: 4px 8px; border-radius: 6px; font-size: 0.65rem; color: var(--primary); font-weight: 700;">
                        SIZE
                    </div>
                </div>
                <div style="position: relative;">
                    <input type="number" 
                           class="issue-qty-input" 
                           data-size="${size}" 
                           placeholder="0" 
                           min="0" 
                           max="${balance}"
                           oninput="this.closest('.size-input-group').classList.toggle('has-value', this.value > 0); updateIssueTotalDisplay();"
                           style="width: 100%; padding-right: 3rem;">
                    <span style="position: absolute; right: 1rem; top: 50%; transform: translateY(-50%); font-size: 0.75rem; color: var(--text-light); font-weight: 600; pointer-events: none;">
                        PCS
                    </span>
                </div>
            </div>
        `;
        container.appendChild(group);
    });
}

// ========== USER MANAGEMENT ==========
const userForm = document.getElementById('user-form');

userForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const userId = document.getElementById('user-id')?.value;
    const newUser = {
        id: userId,
        name: document.getElementById('user-name')?.value || '',
        password: document.getElementById('user-pass')?.value || '',
        department: document.getElementById('user-dept')?.value || '',
        role: document.getElementById('user-role-select')?.value || 'user'
    };

    if (!newUser.id || !newUser.name || !newUser.password) {
        showNotification('Please fill all required fields', 'error');
        return;
    }

    const existingIdx = state.users.findIndex(u => u.id === newUser.id);
    if (existingIdx >= 0) {
        state.users[existingIdx] = newUser;
    } else {
        state.users.push(newUser);
    }

    saveState();
    renderUsers();
    closeModal('user-modal');
    showNotification(existingIdx >= 0 ? 'User updated' : 'User created', 'success');
});

// ========== RENDERING ==========
function updateDashboard() {
    const filteredItems = getFilteredItems();
    const totalOrder = filteredItems.reduce((acc, item) => acc + Object.values(item.sizes).reduce((s, q) => s + q.order, 0), 0);
    const totalRecv = filteredItems.reduce((acc, item) => acc + Object.values(item.sizes).reduce((s, q) => s + q.receive, 0), 0);
    const totalIssued = state.issues
        .filter(iss => (currentUser.role === 'admin' || iss.department === currentUser.department))
        .reduce((acc, iss) => acc + iss.totalQty, 0);
    
    document.getElementById('stat-total-items').textContent = filteredItems.length;
    document.getElementById('stat-total-qty').textContent = totalOrder.toLocaleString();
    document.getElementById('stat-received-qty').textContent = totalRecv.toLocaleString();
    document.getElementById('stat-balance-qty').textContent = (totalRecv - totalIssued).toLocaleString();

    const tbody = document.querySelector('#recent-table tbody');
    if (tbody) {
        tbody.innerHTML = '';
        const lowStyleContainer = document.getElementById('low-stock-styles');
        const lowSizeContainer = document.getElementById('low-stock-sizes');
        if (lowStyleContainer) lowStyleContainer.innerHTML = '';
        if (lowSizeContainer) lowSizeContainer.innerHTML = '';

        const lowStyles = [];
        const lowSizes = [];

        filteredItems.slice().reverse().forEach((item, idx) => {
            const itemTotalRecv = Object.values(item.sizes).reduce((s, q) => s + q.receive, 0);
            const itemTotalIssued = state.issues.filter(iss => iss.itemId === item.id).reduce((s, q) => s + q.totalQty, 0);
            const itemBalance = itemTotalRecv - itemTotalIssued;
            
            if (idx < 5) {
                tbody.innerHTML += `
                    <tr>
                        <td>${item.style}</td>
                        <td>${item.po}</td>
                        <td><span class="badge badge-label">${item.department}</span></td>
                        <td><strong>${itemBalance}</strong></td>
                        <td><span class="badge" style="background: ${itemBalance > 50 ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)'}; color: ${itemBalance > 50 ? '#4ade80' : '#f87171'}">${itemBalance > 50 ? 'Healthy' : 'Low Stock'}</span></td>
                    </tr>
                `;
            }

            if (itemBalance < 50 && itemBalance > 0) {
                lowStyles.push({ style: item.style, po: item.po, balance: itemBalance });
            }

            Object.keys(item.sizes).forEach(size => {
                const sizeBalance = calculateSizeBalance(item, size);
                if (sizeBalance > 0 && sizeBalance < 10) {
                    lowSizes.push({ style: item.style, size, balance: sizeBalance });
                }
            });
        });

        if (lowStyleContainer) {
            if (lowStyles.length === 0) {
                lowStyleContainer.innerHTML = '<p style="font-size: 0.8rem; color: var(--text-light); opacity: 0.5;">All styles healthy.</p>';
            } else {
                lowStyles.slice(0, 3).forEach(s => {
                    lowStyleContainer.innerHTML += `
                        <div style="display: flex; justify-content: space-between; padding: 0.5rem; background: rgba(0,0,0,0.2); border-radius: 8px;">
                            <div style="font-size: 0.8rem;">
                                <div style="font-weight: 700;">${s.style}</div>
                                <div style="font-size: 0.7rem; color: var(--text-light);">${s.po}</div>
                            </div>
                            <div style="font-weight: 800; color: var(--danger);">${s.balance}</div>
                        </div>
                    `;
                });
            }
        }

        if (lowSizeContainer) {
            if (lowSizes.length === 0) {
                lowSizeContainer.innerHTML = '<p style="font-size: 0.8rem; color: var(--text-light); opacity: 0.5;">No urgent sizes.</p>';
            } else {
                lowSizes.slice(0, 4).forEach(s => {
                    lowSizeContainer.innerHTML += `
                        <div style="display: flex; justify-content: space-between; padding: 0.5rem; background: rgba(0,0,0,0.2); border-radius: 8px;">
                            <div style="font-size: 0.8rem;">
                                <span style="font-weight: 700;">${s.style}</span>
                                <span style="font-size: 0.75rem; color: var(--primary); margin-left: 5px;">Size: ${s.size}</span>
                            </div>
                            <div style="font-weight: 800; color: var(--warning);">${s.balance}</div>
                        </div>
                    `;
                });
            }
        }
    }

    updateDashboardCharts();
}

function renderInventory() {
    const filteredItems = getFilteredItems();
    const tbody = document.querySelector('#inventory-table tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    
    filteredItems.forEach(item => {
        const order = Object.values(item.sizes).reduce((s, q) => s + q.order, 0);
        const recv = Object.values(item.sizes).reduce((s, q) => s + q.receive, 0);
        const issued = state.issues.filter(iss => iss.itemId === item.id).reduce((s, q) => s + q.totalQty, 0);
        const balance = recv - issued;
        const rowId = `row-${item.id}`;
        
        let html = `
            <tr class="expand-row" onclick="toggleRow('${rowId}')">
                <td>${ICONS.chevron}</td>
                <td>${item.buyer}</td>
                <td>${item.style}</td>
                <td>${item.po}</td>
                <td>${item.color}</td>
                <td>${order}</td>
                <td>${recv}</td>
                <td><strong>${balance}</strong></td>
                <td onclick="event.stopPropagation()">
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-action" onclick="editItem('${item.id}')" title="Edit">
                            ${ICONS.edit}
                        </button>
                        <button class="btn btn-action btn-delete" onclick="deleteItem('${item.id}')" title="Delete">
                            ${ICONS.delete}
                        </button>
                    </div>
                </td>
            </tr>
            <tr id="${rowId}" class="details-row">
                <td colspan="9">
                    <div class="breakdown-container">
                        <table class="breakdown-table">
                            <thead>
                                <tr>
                                    <th>Size</th>
                                    <th>Order</th>
                                    <th>Recv</th>
                                    <th>Act</th>
                                    <th>Issued</th>
                                    <th>Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${Object.keys(item.sizes).map(size => {
                                    const sData = item.sizes[size];
                                    const sIssued = state.issues
                                        .filter(iss => iss.itemId === item.id)
                                        .reduce((acc, iss) => acc + (iss.sizeWiseQty[size] || 0), 0);
                                    const sBalance = sData.receive - sIssued;
                                    return `<tr>
                                        <td><strong>${size}</strong></td>
                                        <td>${sData.order}</td>
                                        <td>${sData.receive}</td>
                                        <td>${sData.actual}</td>
                                        <td style="color: var(--danger)">${sIssued}</td>
                                        <td style="font-weight: 800; color: ${sBalance < 10 ? 'var(--warning)' : 'var(--success)'}">${sBalance}</td>
                                    </tr>`;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </td>
            </tr>
        `;
        tbody.innerHTML += html;
    });
}

window.toggleRow = (rowId) => {
    const row = document.getElementById(rowId);
    if (!row) return;
    const parentRow = row.previousElementSibling;
    const isActive = row.classList.contains('active');
    
    document.querySelectorAll('.details-row.active').forEach(r => r.classList.remove('active'));
    document.querySelectorAll('.expand-row.active').forEach(r => r.classList.remove('active'));
    
    if (!isActive) {
        row.classList.add('active');
        parentRow.classList.add('active');
    }
};

function renderIssues() {
    const filteredIssues = state.issues.filter(iss => 
        currentUser.role === 'admin' || iss.department === currentUser.department
    );
    const tbody = document.querySelector('#issues-table tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    filteredIssues.reverse().forEach(iss => {
        const isPending = iss.status === 'pending_delete';
        tbody.innerHTML += `
            <tr class="${isPending ? 'pending-row' : ''}">
                <td>${iss.reqNo}</td>
                <td>${iss.lineNo}</td>
                <td>${iss.style} ${isPending ? '<span class="badge badge-danger">PENDING</span>' : ''}</td>
                <td>${iss.po}</td>
                <td>${iss.totalQty}</td>
                <td>${iss.date}</td>
                <td onclick="event.stopPropagation()">
                    <div style="display: flex; gap: 0.5rem;">
                        ${currentUser.role === 'admin' 
                            ? `<button class="btn btn-action btn-delete" onclick="deleteIssue('${iss.id}')" title="Delete">
                                ${ICONS.delete}
                            </button>`
                            : `<button class="btn btn-action btn-warning" onclick="requestDeleteIssue('${iss.id}')" ${isPending ? 'disabled' : ''}>
                                ${ICONS.alert}
                            </button>`
                        }
                    </div>
                </td>
            </tr>
        `;
    });
}

function renderUsers() {
    const tbody = document.querySelector('#users-table tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    state.users.forEach(u => {
        tbody.innerHTML += `
            <tr>
                <td><strong>${u.id}</strong></td>
                <td>${u.name}</td>
                <td><span class="badge badge-label">${u.department}</span></td>
                <td><span class="badge">${u.role}</span></td>
                <td onclick="event.stopPropagation()">
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-ghost" onclick="editUser('${u.id}')" title="Edit">
                            ${ICONS.edit}
                        </button>
                        <button class="btn btn-ghost" onclick="resetPassword('${u.id}')" title="Reset Password">
                            ${ICONS.key}
                        </button>
                        ${u.id !== 'admin' ? `
                            <button class="btn btn-ghost btn-delete" onclick="deleteUser('${u.id}')" title="Delete">
                                ${ICONS.delete}
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    });
}

// ========== HELPERS ==========
function getFilteredItems() {
    const items = currentUser?.role === 'admin' 
        ? state.items 
        : state.items.filter(i => i.department === currentUser?.department);
    return items;
}

function calculateSizeBalance(item, sizeName) {
    const recv = item.sizes[sizeName]?.receive || 0;
    const issued = state.issues
        .filter(iss => iss.itemId === item.id)
        .reduce((acc, iss) => acc + (iss.sizeWiseQty[sizeName] || 0), 0);
    return recv - issued;
}

function populateSelect(id, options) {
    const select = document.getElementById(id);
    if (select) {
        select.innerHTML = options.map(o => `<option value="${o}">${o}</option>`).join('');
    }
}

function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'flex';
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.style.display = 'none';
}

// ========== GLOBAL FUNCTIONS ==========
window.closeModal = closeModal;
window.openModal = openModal;

window.deleteItem = async (id) => {
    if (confirm('Permanently delete this item and all its issues?')) {
        if (fileHandle) {
            const perm = await fileHandle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                showNotification('Permission denied. Cannot save to file.', 'error');
                return;
            }
        }

        state.items = state.items.filter(i => i.id !== id);
        state.issues = state.issues.filter(iss => iss.itemId !== id);
        
        if (!fileHandle) {
            showNotification('Warning: Not connected to data.json. Change saved to browser only.', 'warning');
        }
        
        await saveState();
        renderInventory();
        updateDashboard();
        showNotification('Item and related issues deleted permanently', 'success');
    }
};

window.editItem = (id) => {
    const item = state.items.find(i => i.id === id);
    if (!item) return;
    
    editingItemId = id;
    document.getElementById('item-modal-title').textContent = 'Edit Item';
    document.getElementById('item-mrr').value = item.mrrNo || '';
    document.getElementById('item-supplier').value = item.supplier || '';
    document.getElementById('item-buyer').value = item.buyer;
    document.getElementById('item-style').value = item.style;
    document.getElementById('item-po').value = item.po;
    document.getElementById('item-color').value = item.color;
    document.getElementById('item-dept').value = item.department;
    
    const container = document.getElementById('size-entry-grid');
    container.querySelectorAll('.size-input-row').forEach(r => r.remove());
    Object.keys(item.sizes).forEach(s => {
        addSizeInputRow({ name: s, ...item.sizes[s] });
    });
    
    openModal('item-modal');
};

window.deleteUser = (id) => {
    if (id === 'admin') {
        showNotification('Cannot delete admin account', 'error');
        return;
    }
    if (confirm('Delete this user?')) {
        state.users = state.users.filter(u => u.id !== id);
        saveState();
        renderUsers();
        showNotification('User deleted', 'success');
    }
};

window.editUser = (id) => {
    const user = state.users.find(u => u.id === id);
    if (!user) return;
    
    document.getElementById('user-modal-title').textContent = 'Edit User: ' + id;
    document.getElementById('user-id').value = user.id;
    document.getElementById('user-id').readOnly = true;
    document.getElementById('user-name').value = user.name;
    document.getElementById('user-pass').value = user.password;
    document.getElementById('user-dept').value = user.department;
    document.getElementById('user-role-select').value = user.role;
    openModal('user-modal');
};

window.resetPassword = (id) => {
    const newPass = prompt('Enter new password for ' + id + ':');
    if (newPass && newPass.length > 0) {
        const u = state.users.find(u => u.id === id);
        if (u) {
            u.password = newPass;
            saveState();
            showNotification('Password reset for ' + id, 'success');
        }
    }
};

window.deleteIssue = async (id) => {
    if (confirm('Permanently delete this issue?')) {
        if (fileHandle) {
            const perm = await fileHandle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                showNotification('Permission denied. Cannot save to file.', 'error');
                return;
            }
        }

        state.issues = state.issues.filter(i => i.id !== id);
        
        if (!fileHandle) {
            showNotification('Warning: Not connected to data.json. Change saved to browser only.', 'warning');
        }
        
        await saveState();
        renderIssues();
        updateDashboard();
        showNotification('Issue deleted permanently', 'success');
    }
};

window.requestDeleteIssue = (id) => {
    if (confirm('Request admin approval to delete this record?')) {
        const iss = state.issues.find(i => i.id === id);
        if (iss) {
            iss.status = 'pending_delete';
            saveState();
            showNotification('Delete request sent to admin', 'info');
            renderIssues();
        }
    }
};

// Modal handlers
document.getElementById('open-add-item-modal')?.addEventListener('click', () => {
    editingItemId = null;
    document.getElementById('item-modal-title').textContent = 'Add New Item';
    itemForm.reset();
    document.getElementById('size-entry-grid').querySelectorAll('.size-input-row').forEach(r => r.remove());
    openModal('item-modal');
});

document.getElementById('open-issue-modal')?.addEventListener('click', () => {
    issueForm.reset();
    const select = document.getElementById('issue-item-select');
    const items = getFilteredItems();
    
    // Calculate total balance for each item
    const itemsWithBalance = items.map(i => {
        const totalRecv = Object.values(i.sizes).reduce((s, q) => s + q.receive, 0);
        const totalIssued = state.issues.filter(iss => iss.itemId === i.id).reduce((s, q) => s + q.totalQty, 0);
        const balance = totalRecv - totalIssued;
        return { ...i, balance };
    });
    
    select.innerHTML = '<option value="">Choose item...</option>' + 
        itemsWithBalance.map(i => `<option value="${i.id}" data-balance="${i.balance}">
            [${i.style} | PO: ${i.po} | Supplier: ${i.supplier || 'N/A'} | Available: ${i.balance}]
        </option>`).join('');
    document.getElementById('issue-size-grid').innerHTML = '';
    openModal('issue-modal');
});

document.getElementById('open-add-user-modal')?.addEventListener('click', () => {
    document.getElementById('user-modal-title').textContent = 'Create New User';
    document.getElementById('user-id').readOnly = false;
    userForm.reset();
    openModal('user-modal');
});

document.getElementById('btn-add-item-fast')?.addEventListener('click', () => {
    document.getElementById('open-add-item-modal')?.click();
});

document.getElementById('issue-item-select')?.addEventListener('change', populateIssueSizes);

// ========== THEME MANAGEMENT ==========
function applyTheme(color, dark) {
    document.documentElement.setAttribute('data-theme-color', color);
    const mode = dark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', mode);
    
    const sunIcon = document.getElementById('mode-icon-sun');
    const moonIcon = document.getElementById('mode-icon-moon');
    if (sunIcon && moonIcon) {
        sunIcon.style.display = dark ? 'none' : 'block';
        moonIcon.style.display = dark ? 'block' : 'none';
    }
    
    document.querySelectorAll('.theme-dot').forEach(dot => {
        dot.classList.remove('active');
        if (dot.getAttribute('data-color') === color) dot.classList.add('active');
    });
    
    localStorage.setItem('nexgen_theme', color);
    localStorage.setItem('nexgen_dark', dark);
    currentTheme = color;
    isDarkMode = dark;
}

document.querySelectorAll('.theme-dot[data-color]').forEach(dot => {
    dot.addEventListener('click', () => {
        applyTheme(dot.getAttribute('data-color'), isDarkMode);
    });
});

document.getElementById('mode-toggle-btn')?.addEventListener('click', () => {
    applyTheme(currentTheme, !isDarkMode);
});

// ========== INITIALIZATION ==========
(async () => {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            state = JSON.parse(stored);
        } else {
            saveState();
        }
    } catch (e) {
        console.error('Storage error:', e);
        showNotification('Storage error. Using defaults.', 'warning');
    }

    if (currentUser) {
        initApp();
        // Try to restore file handle
        const stored = await getStoredHandle();
        if (stored && typeof stored.queryPermission === 'function') {
            // Check if we already have permission (rare after reload, but possible)
            if (await stored.queryPermission({ mode: 'readwrite' }) === 'granted') {
                fileHandle = stored;
                const statusEl = document.getElementById('db-status-indicator');
                if (statusEl) {
                    statusEl.innerHTML = '<span class="badge badge-success">● Auto-Connected to data.json</span>';
                }
            } else {
                const statusEl = document.getElementById('db-status-indicator');
                if (statusEl) {
                    statusEl.innerHTML = '<span class="badge" style="background: rgba(255, 193, 7, 0.1); color: #ffc107;">● Click "Connect" to Resume Sync</span>';
                }
            }
        }
    } else {
        applyTheme(currentTheme, isDarkMode);
        if (authPage) authPage.style.display = 'flex';
    }
})();
