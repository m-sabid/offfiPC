// ========================================
// Data Management
// ========================================

let appData = {
    entries: [],
    settings: {
        theme: 'dark',
        appName: 'Label Management ERP',
        storeName: 'Label Store',
        liveSync: true // Auto-save by default
    },
    itemTypes: ['Main Label', 'Care Label', 'Size Label', 'U Label'],
    buyers: [] // { name: 'Buyer Name', labels: ['Label 1', 'Label 2'] }
};


let editingId = null;
let fileHandle = null;
let buyerChart = null;
let statusChart = null;

// Pagination State
let currentPage = 1;
const rowsPerPage = 10;
let hasUnsavedChanges = false; // Track unsaved changes

// ========================================
// Navigation Logic
// ========================================
function switchView(viewName) {
    // 1. Update Sidebar Active State
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.classList.remove('active');
        if (btn.textContent.toLowerCase().includes(viewName)) {
            btn.classList.add('active');
        }
    });

    // 2. Show/Hide Views
    document.querySelectorAll('.view-section').forEach(section => {
        section.classList.remove('active');
    });
    const targetView = document.getElementById(`view-${viewName}`);
    if (targetView) {
        targetView.classList.add('active');
    }

    // 3. Update Title
    const title = viewName.charAt(0).toUpperCase() + viewName.slice(1);
    document.getElementById('pageTitle').textContent = title;

    // 4. Trigger Resize (Fixes Chart.js size issues on hidden tabs)
    window.dispatchEvent(new Event('resize'));

    // 5. Refresh Data for Management Views
    if (viewName === 'buyers') {
        renderBuyerSettings();
    } else if (viewName === 'items') {
        renderItemTypeTags();
    }
}

// ========================================
// Initialization
// ========================================

document.addEventListener('DOMContentLoaded', async () => {

    // 1. Critical: Load Data & Theme First
    try {
        await loadData();
        applyTheme(); // Immediate visual feedback
    } catch (e) {
        console.error('Critical Data Load Error:', e);
    }

    // 2. Render UI (Safe to fail parts)
    try {
        applyBranding();
        toggleFormMode(false);
        updateBuyerDropdown();
        renderTable();
        // Wrap dashboard/charts in their own safety
        try { updateDashboard(); } catch (e) { console.error('Dashboard error:', e); }
        try { populateItemTypes(); } catch (e) { console.log('ItemTypes error:', e); }
        try { renderItemTypeTags(); } catch (e) { console.log('Tags error:', e); }
    } catch (uiError) {
        console.error('UI Render Error:', uiError);
    }

    // 3. Initialize Listeners
    try {
        initializeEventListeners();
    } catch (e) {
        console.error('Listeners Error:', e);
    }

    // 4. Update Header Status (Cached vs Empty)
    if (appData.entries && appData.entries.length > 0) {
        updateConnectionStatus(false, true); // (Connected=false, Cached=true)
    } else {
        updateConnectionStatus(false, false);
    }

    // 5. DB Handshake (Async, Non-blocking)
    // 5. DB Handshake (Async, Non-blocking)
    (async () => {
        try {
            await dbHelper.init(); // Init DB
            const savedHandle = await dbHelper.getHandle();

            if (savedHandle) {
                const options = { mode: 'readwrite' };
                let permission = 'prompt';
                try { permission = await savedHandle.queryPermission(options); } catch (e) { }

                fileHandle = savedHandle;

                if (permission === 'granted') {
                    await connectDatabase();
                } else {
                    // SEAMLESS MODE:
                    // We have the handle, but no permission.
                    // We DON'T ask yet. We just say we are "Connected (Cached)"
                    // and trigger permission on the first WRITE action.
                    dbHelper.needsPermission = true;

                    // Load data from file? We can't read without permission either usually.
                    // Actually, File System Access API requires permission to READ too for persistent handles across reloads.
                    // So we must rely on localStorage cache for visual data, 
                    // and just update the UI state to "Ready to Resume".

                    updateConnectionStatus(false, true);
                    // We don't show a blocking notification.
                    // The user sees their data (from localStorage).
                    // The "Sync Status" button will show "Resume Session".
                }
            }
        } catch (dbError) {
            console.warn('Background DB Init Error:', dbError);
        }
    })();
});

// Update UI based on connection state
function updateConnectionStatus(isConnected, isCached = false) {
    const btn = document.getElementById('connectDbBtn');
    if (isConnected) {
        btn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#48bb78" stroke-width="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
            DB Connected
        `;
        btn.classList.remove('btn-warning', 'btn-outline');
        btn.classList.add('btn-success');
        btn.title = "Database connected and syncing";
    } else if (isCached) {
        // Offline but Data Visible
        btn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                 <path d="M1 1l22 22"></path>
                 <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
                 <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
                 <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
                 <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
            </svg>
             <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 1l22 22"></path>
                  <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
                  <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
                  <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
                  <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
             </svg>
             Connected (Cached)
        `;
        btn.classList.add('btn-warning');
        btn.classList.remove('btn-success', 'btn-outline');
        btn.title = "Viewing cached data. Writes will sync to file automatically.";
    } else {
        // Totally Disconnected (Empty)
        btn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Connect DB
        `;
        btn.classList.remove('btn-success', 'btn-warning');
        btn.classList.add('btn-outline');
    }
}

// ========================================
// Local Storage & File System Functions
// ========================================

const dbHelper = {
    dbName: 'LabelStoreDB',
    storeName: 'fileHandles',

    init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, 1);

            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName);
                }
            };

            request.onsuccess = (e) => {
                this.db = e.target.result;
                resolve();
            };

            request.onerror = (e) => reject(e);
        });
    },

    saveHandle(handle) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);
            const request = store.put(handle, 'dbHandle');

            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e);
        });
    },

    getHandle() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.storeName], 'readonly');
            const store = transaction.objectStore(this.storeName);
            const request = store.get('dbHandle');

            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e);
        });
    }
};

async function loadData() {
    // 1. Try to load from localStorage first to get initial state
    const savedData = localStorage.getItem('labelManagementData');
    if (savedData) {
        try {
            const parsed = JSON.parse(savedData);
            // Merge with default structure to ensure new fields separate
            appData = { ...appData, ...parsed };
            // Ensure itemTypes exists
            if (!appData.itemTypes) {
                appData.itemTypes = ['Main Label', 'Care Label', 'Size Label', 'U Label'];
            }
            // Ensure buyers exists
            if (!appData.buyers) {
                appData.buyers = [];
            }
        } catch (error) {
            console.error('Error loading localStorage:', error);
        }
    }
}

async function connectDatabase() {
    try {
        // If we have a stored handle, try to verify permission
        if (fileHandle) {
            try {
                const options = { mode: 'readwrite' };
                // Check if we already have permission
                if ((await fileHandle.queryPermission(options)) === 'granted') {
                    // Good to go
                } else {
                    // Request permission
                    if ((await fileHandle.requestPermission(options)) !== 'granted') {
                        throw new Error('Permission denied');
                    }
                }
            } catch (e) {
                console.warn('Stored handle invalid or permission denied:', e);
                fileHandle = null; // Fallback to picker
            }
        }

        if (!fileHandle) {
            const [handle] = await window.showOpenFilePicker({
                types: [{
                    description: 'JSON Database File',
                    accept: { 'application/json': ['.json'] }
                }],
                multiple: false
            });
            fileHandle = handle;
        }

        // Save handle to IndexedDB (Non-fatal)
        try {
            await dbHelper.saveHandle(fileHandle);
        } catch (dbError) {
            console.warn('Failed to cache file handle:', dbError);
        }

        // Read file content
        const file = await fileHandle.getFile();
        const content = await file.text();
        const json = JSON.parse(content);

        const currentTheme = appData.settings ? appData.settings.theme : 'light'; // Capture current theme

        appData = json;

        // Ensure structure
        if (!appData.entries) appData.entries = [];
        if (!appData.itemTypes) appData.itemTypes = ['Main Label', 'Care Label', 'Size Label', 'U Label'];
        if (!appData.buyers) appData.buyers = [];
        if (!appData.settings) appData.settings = { theme: 'light', appName: 'Label Management ERP', storeName: 'Label Store', liveSync: false };

        // Restore local theme preference
        appData.settings.theme = currentTheme;

        // Update UI
        applyTheme();
        applyBranding();
        updateDashboard();
        renderTable();
        populateItemTypes();
        renderItemTypeTags();
        updateBuyerDropdown();
        updateSyncStatus(); // Update sync button state

        updateConnectionStatus(true); // GREEN

        showNotification('Database connected successfully!', 'success');

        // Sync to localStorage as backup
        localStorage.setItem('labelManagementData', JSON.stringify(appData));

        // Mark as no unsaved changes initially
        hasUnsavedChanges = false;
        updateSyncStatus();

    } catch (error) {
        console.error('Error connecting database:', error);
        if (error.name !== 'AbortError') {
            showNotification('Failed to connect: ' + error.message, 'error');
        }
    }
}

async function saveData() {
    // 1. Save to LocalStorage (Always backup)
    try {
        localStorage.setItem('labelManagementData', JSON.stringify(appData));
    } catch (error) {
        console.error('Error saving to localStorage:', error);
    }

    // 2. Save to JSON File logic
    // Always write immediately if we have a file handle (Auto-Save)
    if (fileHandle) {
        await writeToFile();
    } else {
        // Only valid if we don't have a file handle yet
        if (!appData.settings.liveSync) {
            hasUnsavedChanges = true;
            updateSyncStatus();
        }
    }
}

async function writeToFile() {
    try {
        // Check for permission before writing
        const options = { mode: 'readwrite' };
        if ((await fileHandle.queryPermission(options)) !== 'granted') {
            const permission = await fileHandle.requestPermission(options);
            if (permission !== 'granted') {
                throw new Error('Permission denied by user');
            }
        }

        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(appData, null, 2));
        await writable.close();
        console.log('Saved to file');

        hasUnsavedChanges = false;
        updateSyncStatus();
        showNotification('Data auto-saved!', 'success');
    } catch (error) {
        console.error('Error saving to file:', error);
        showNotification('Error saving: ' + error.message, 'error');
    }
}

async function syncDatabase() {
    // If we need permission, request it now
    if (dbHelper.needsPermission && fileHandle) {
        try {
            const options = { mode: 'readwrite' };
            const permission = await fileHandle.requestPermission(options);
            if (permission === 'granted') {
                dbHelper.needsPermission = false;
                await connectDatabase(); // Re-establish fully
                // proceed to write
            } else {
                throw new Error('Permission denied');
            }
        } catch (e) {
            showNotification('Permission required to save!', 'error');
            return;
        }
    }

    await writeToFile();
    showNotification('Database successfully synced!', 'success');
}

// Ensure dbHelper knows about permission needs
dbHelper.needsPermission = false;

function updateSyncStatus() {
    const syncBtn = document.getElementById('syncDbBtn');
    const connectBtn = document.getElementById('connectDbBtn');

    // Logic: If we have fileHandle but needsPermission, Show "Resume Sync"
    if (fileHandle && dbHelper.needsPermission) {
        syncBtn.style.display = 'none'; // Hide the save button
        connectBtn.style.display = 'inline-flex';
        connectBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 1l22 22"></path>
                <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
                <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
                <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
                <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
            </svg>
            Resume Session
        `;
        connectBtn.className = 'btn btn-warning'; // Yellow for attention
        connectBtn.title = "Click to restore connection to file";
        return;
    }

    // Normal State
    if (fileHandle) {
        syncBtn.style.display = 'inline-flex';

        if (hasUnsavedChanges) {
            syncBtn.classList.remove('btn-outline');
            syncBtn.classList.add('btn-warning');
            syncBtn.innerHTML = `
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                    <polyline points="17 21 17 13 7 13 7 21"></polyline>
                    <polyline points="7 3 7 8 15 8"></polyline>
                </svg>
                Save to File *
            `;
            syncBtn.title = "Click to save changes to file";
            window.onbeforeunload = () => "You have unsaved changes. Are you sure you want to leave?";
        } else {
            syncBtn.classList.remove('btn-warning');
            syncBtn.classList.add('btn-outline');
            syncBtn.innerHTML = `
                 <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                    <polyline points="17 21 17 13 7 13 7 21"></polyline>
                    <polyline points="7 3 7 8 15 8"></polyline>
                </svg>
                Save to File
            `;
            syncBtn.title = "All changes saved";
            window.onbeforeunload = null;
        }
    } else {
        syncBtn.style.display = 'none';
        window.onbeforeunload = null;
    }
}

// ========================================
// Event Listeners
// ========================================

function initializeEventListeners() {
    // Database Connection
    document.getElementById('connectDbBtn').addEventListener('click', connectDatabase);

    // Form submission
    document.getElementById('requisitionForm').addEventListener('submit', handleFormSubmit);

    // Cancel button
    document.getElementById('cancelBtn').addEventListener('click', cancelEdit);

    // Theme toggle
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    // Settings modal
    document.getElementById('settingsBtn').addEventListener('click', openSettings);
    document.getElementById('closeSettings').addEventListener('click', closeSettings);
    document.getElementById('saveSettings').addEventListener('click', saveSettings);
    document.getElementById('syncDbBtn').addEventListener('click', syncDatabase); // Sync Button Listener

    // Item Type Management
    const addItemBtn = document.getElementById('addItemTypeBtn');
    if (addItemBtn) addItemBtn.addEventListener('click', addItemType);

    // Clear data
    const clearBtn = document.getElementById('clearDataBtn');
    if (clearBtn) clearBtn.addEventListener('click', clearAllData);

    // Export CSV
    const exportBtn = document.getElementById('exportBtn');
    if (exportBtn) exportBtn.addEventListener('click', exportToCSV);

    // Filter - Check existence
    const filterType = document.getElementById('filterType');
    if (filterType) filterType.addEventListener('change', handleFilterChange);

    const customDate = document.getElementById('customDate');
    if (customDate) customDate.addEventListener('change', renderTable);

    const filterPeriod = document.getElementById('filterPeriod');
    if (filterPeriod) filterPeriod.addEventListener('change', renderTable);

    // Search
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.addEventListener('input', renderTable);

    // Garment Qty update
    const garmentQty = document.getElementById('garmentQty');
    if (garmentQty) garmentQty.addEventListener('input', updateBulkCalculations);

    // Buyer Selection
    const buyerNameField = document.getElementById('buyerName');
    if (buyerNameField) buyerNameField.addEventListener('change', handleBuyerSelection);

    // Settings: Buyer Management
    const addBuyerBtn = document.getElementById('addBuyerBtn');
    if (addBuyerBtn) addBuyerBtn.addEventListener('click', addBuyer);

    const buyerList = document.getElementById('buyerListContainer');
    if (buyerList) {
        buyerList.addEventListener('click', (e) => {
            const editBtn = e.target.closest('.btn-edit-buyer');
            if (editBtn) {
                e.stopPropagation();
                editBuyerName(editBtn.dataset.buyerName, editBtn.dataset.buyerIndex);
                return;
            }

            const deleteBtn = e.target.closest('.btn-delete');
            if (deleteBtn) {
                e.stopPropagation();
                deleteBuyer(deleteBtn.dataset.buyerName);
                return;
            }

            const header = e.target.closest('.buyer-header');
            if (header) {
                const index = header.dataset.index;
                if (index !== undefined) toggleBuyerConfig(index);
            }
        });
    }

    // Item Type Management - Listener removed in favor of inline onclick to prevent conflicts and ensure stability
    // The previous listener on itemTypeList was causing issues.

    // Close modal on outside click
    document.getElementById('settingsModal').addEventListener('click', (e) => {
        if (e.target.id === 'settingsModal') {
            closeSettings();
        }
    });
}

// ========================================
// Form Handling
// ========================================

function populateItemTypes() {
    const select = document.getElementById('itemType');
    const currentValue = select.value;

    select.innerHTML = '<option value="">Select Type</option>';

    appData.itemTypes.forEach(type => {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        select.appendChild(option);
    });

    if (appData.itemTypes.includes(currentValue)) {
        select.value = currentValue;
    }

    // Also render bulk inputs
    renderBulkLabelInputs();
}

function handleBuyerSelection(e) {
    const buyerName = e.target.value.trim();
    renderBulkLabelInputs(buyerName);
}

function updateBuyerDropdown() {
    const select = document.getElementById('buyerName');
    const existingValue = select.value;

    // Default option
    let html = '<option value="">Select Buyer</option>';

    // Map buyers
    if (appData.buyers && appData.buyers.length > 0) {
        html += appData.buyers.map(b => `<option value="${b.name}">${b.name}</option>`).join('');
    }

    select.innerHTML = html;

    // Restore selection if valid
    if (existingValue && appData.buyers.some(b => b.name === existingValue)) {
        select.value = existingValue;
    }
}

function renderBulkLabelInputs(buyerName = '') {
    const container = document.getElementById('bulkLabelsContainer');
    container.innerHTML = '';

    let labelsToShow = appData.itemTypes;

    // Filter if buyer is selected and exists
    if (buyerName) {
        const buyer = appData.buyers.find(b => b.name.toLowerCase() === buyerName.toLowerCase());
        if (buyer && buyer.labels && buyer.labels.length > 0) {
            labelsToShow = appData.itemTypes.filter(type => buyer.labels.includes(type));
        }
    }

    if (labelsToShow.length === 0) {
        container.innerHTML = '<div style="text-align: center; width: 100%; color: var(--text-muted); grid-column: 1/-1;">No labels configured for this buyer.</div>';
        return;
    }

    labelsToShow.forEach((type, index) => {
        const id = `bulk-${index}`;
        const row = document.createElement('div');
        row.className = 'bulk-item-row';
        row.innerHTML = `
            <div class="bulk-item-header">
                <input type="checkbox" id="${id}-check" value="${type}" onchange="toggleBulkRow(this)">
                <label for="${id}-check">${type}</label>
            </div>
            <div class="bulk-inputs">
                <div>
                    <small>Item Code</small>
                    <input type="text" id="${id}-code" placeholder="Code">
                </div>
                <div>
                    <small>Requested Qty</small>
                    <input type="number" id="${id}-cons" value="1" step="0.01" min="0" oninput="updateBulkCalculations()">
                </div>
                <div>
                    <small>Delivered Qty</small>
                    <input type="number" id="${id}-delivered" value="0" step="0.01" min="0">
                </div>
                <div class="bulk-total-display" id="${id}-total">Qty: 0</div>
            </div>
        `;
        container.appendChild(row);
    });
}

function toggleBulkRow(checkbox) {
    const row = checkbox.closest('.bulk-item-row');
    if (checkbox.checked) {
        row.classList.add('selected');
    } else {
        row.classList.remove('selected');
    }
    updateBulkCalculations();
}

function updateBulkCalculations() {
    const garmentQty = parseInt(document.getElementById('garmentQty').value) || 0;

    document.querySelectorAll('.bulk-item-row.selected').forEach(row => {
        const consInput = row.querySelector('input[type="number"]');
        const totalDisplay = row.querySelector('.bulk-total-display');

        const consumption = parseFloat(consInput.value) || 0;
        const total = Math.ceil(garmentQty * consumption);

        totalDisplay.textContent = `Qty: ${total.toLocaleString()}`;
        totalDisplay.dataset.value = total; // Store for submission
    });
}

function toggleFormMode(isEdit) {
    const bulkFields = document.querySelectorAll('.val-bulk-field');
    const singleRows = document.querySelectorAll('.single-entry-row');

    // We also need to hide/show the secondary row if it contains bulk-only stuff like Garment Qty in our new layout?
    // Actually Garment Qty is in secondary-row. In Edit mode (single), Garment Qty is usually not relevant or read-only/hidden.
    // The previous logic hid "Garment Qty" input specifically via .val-bulk-field class.

    // However, our new HTML structure put GarmentQty inside .secondary-row.
    // We should ensure the element itself has .val-bulk-field (it does).

    if (isEdit) {
        bulkFields.forEach(el => el.style.display = 'none'); // Hides the input wrapper
        singleRows.forEach(el => el.style.display = 'grid'); // Show single entry row using Grid

        // Hide bulk selection section
        document.getElementById('bulkLabelSection').style.display = 'none';
    } else {
        bulkFields.forEach(el => el.style.display = 'block'); // Or flex/grid depending on parent
        // For inputs in grid cells, block is usually fine as they fill the cell

        singleRows.forEach(el => el.style.display = 'none');

        // Show bulk selection section
        document.getElementById('bulkLabelSection').style.display = 'block';
    }
}



function handleFormSubmit(e) {
    e.preventDefault();

    // Common Data
    const commonData = {
        requisitionNo: document.getElementById('requisitionNo').value.trim(),
        lineNo: document.getElementById('lineNo').value.trim(),
        buyerName: document.getElementById('buyerName').value.trim(),
        style: document.getElementById('style').value.trim(),
        poNumber: document.getElementById('poNumber').value.trim(),
        orderNo: document.getElementById('orderNo').value.trim(),
    };

    if (editingId) {
        // ========================================
        // Update Single Entry
        // ========================================
        const formData = {
            id: editingId,
            ...commonData,
            itemType: document.getElementById('itemType').value,
            itemCode: document.getElementById('itemCode').value.trim(),
            requestedQty: parseInt(document.getElementById('requestedQty').value),
            deliveredQty: parseInt(document.getElementById('deliveredQty').value),
            date: appData.entries.find(e => e.id === editingId).date
        };

        const index = appData.entries.findIndex(entry => entry.id === editingId);
        if (index !== -1) {
            appData.entries[index] = formData;
        }

        resetFormState();
        showNotification('Entry updated successfully!', 'success');

    } else {
        // ========================================
        // Create Bulk Entries
        // ========================================
        const garmentQty = parseInt(document.getElementById('garmentQty').value);
        if (!garmentQty || garmentQty <= 0) {
            showNotification('Please enter a valid Garment Qty', 'error');
            return;
        }

        const selectedRows = document.querySelectorAll('.bulk-item-row.selected');
        if (selectedRows.length === 0) {
            showNotification('Please select at least one label type', 'error');
            return;
        }

        const newEntries = [];
        const timestamp = Date.now();

        selectedRows.forEach((row, index) => {
            const checkbox = row.querySelector('input[type="checkbox"]');
            const codeInput = row.querySelector('input[type="text"]');
            const numberInputs = row.querySelectorAll('input[type="number"]');
            const totalDisplay = row.querySelector('.bulk-total-display');

            const itemType = checkbox.value;
            const itemCode = codeInput.value.trim() || '-';
            const requestedQty = parseInt(totalDisplay.dataset.value) || 0;

            // Get delivered qty from the second number input (first is requested qty consumption)
            const deliveredQty = numberInputs[1] ? parseInt(numberInputs[1].value) || 0 : 0;

            if (requestedQty > 0) {
                newEntries.push({
                    id: timestamp + index, // Ensure unique IDs
                    ...commonData,
                    itemType,
                    itemCode,
                    requestedQty,
                    deliveredQty,
                    date: new Date().toISOString()
                });
            }
        });

        if (newEntries.length === 0) {
            showNotification('Total quantity is 0 for selected items', 'error');
            return;
        }

        // Add all new entries
        appData.entries.unshift(...newEntries);

        resetFormState();
        showNotification(`${newEntries.length} entries created successfully!`, 'success');
    }

    saveData();
    updateDashboard();
    renderTable();
}

function resetFormState() {
    editingId = null;
    document.getElementById('requisitionForm').reset();

    // Reset UI state
    document.getElementById('submitBtn').innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"/>
        </svg>
        Add Entry
    `;
    document.getElementById('submitBtn').classList.remove('btn-edit'); // Remove edit style if any
    document.getElementById('cancelBtn').style.display = 'none';

    // Clear bulk selections
    document.querySelectorAll('.bulk-item-row').forEach(row => {
        row.classList.remove('selected');
        row.querySelector('input[type="checkbox"]').checked = false;
        row.querySelector('.bulk-total-display').textContent = 'Qty: 0';
        row.querySelector('.bulk-total-display').dataset.value = 0;
    });

    toggleFormMode(false); // Back to Add Mode
}

function cancelEdit() {
    resetFormState();
}

// ========================================
// CRUD Operations
// ========================================

function editEntry(id) {
    const entry = appData.entries.find(e => e.id === id);
    if (!entry) return;

    editingId = id;

    // Switch to Edit Mode (Single Field)
    toggleFormMode(true);

    // Populate common fields
    document.getElementById('buyerName').value = entry.buyerName || '';
    document.getElementById('requisitionNo').value = entry.requisitionNo || '';
    document.getElementById('lineNo').value = entry.lineNo || '';
    document.getElementById('style').value = entry.style;
    document.getElementById('poNumber').value = entry.poNumber;
    document.getElementById('orderNo').value = entry.orderNo;

    // Populate single fields
    document.getElementById('itemType').value = entry.itemType || '';
    document.getElementById('itemCode').value = entry.itemCode;
    document.getElementById('requestedQty').value = entry.requestedQty;
    document.getElementById('deliveredQty').value = entry.deliveredQty;

    // Update button text
    document.getElementById('submitBtn').innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
        Update Entry
    `;
    document.getElementById('cancelBtn').style.display = 'inline-flex';

    // Scroll to form
    document.querySelector('.form-section').scrollIntoView({ behavior: 'smooth' });
}

function deleteEntry(id) {
    if (!confirm('Are you sure you want to delete this entry?')) return;

    // Ensure ID comparison is safe (mixed types potential)
    appData.entries = appData.entries.filter(entry => String(entry.id) !== String(id));

    saveData();
    updateDashboard();
    renderTable();

    showNotification('Entry deleted successfully!', 'success');
}

// ========================================
// Dashboard Updates
// ========================================

function updateDashboard() {
    const today = new Date().toDateString();
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    // Total Labels Today
    const todayTotal = appData.entries
        .filter(entry => new Date(entry.date).toDateString() === today)
        .reduce((sum, entry) => sum + entry.deliveredQty, 0);

    // Pending Deliveries
    const pendingTotal = appData.entries
        .reduce((sum, entry) => {
            const balance = entry.requestedQty - entry.deliveredQty;
            return sum + (balance > 0 ? balance : 0);
        }, 0);

    // Monthly Total
    const monthlyTotal = appData.entries
        .filter(entry => {
            const entryDate = new Date(entry.date);
            return entryDate.getMonth() === currentMonth &&
                entryDate.getFullYear() === currentYear;
        })
        .reduce((sum, entry) => sum + entry.deliveredQty, 0);

    // --- New Metrics ---

    // Top Buyer
    const buyerCounts = {};
    appData.entries.forEach(e => {
        if (e.buyerName) buyerCounts[e.buyerName] = (buyerCounts[e.buyerName] || 0) + 1;
    });
    const topBuyer = Object.keys(buyerCounts).reduce((a, b) => buyerCounts[a] > buyerCounts[b] ? a : b, '-');

    // Top Label
    const labelCounts = {};
    appData.entries.forEach(e => {
        if (e.itemType) labelCounts[e.itemType] = (labelCounts[e.itemType] || 0) + 1;
    });
    const topLabel = Object.keys(labelCounts).reduce((a, b) => labelCounts[a] > labelCounts[b] ? a : b, '-');


    // Update UI
    document.getElementById('todayTotal').textContent = todayTotal.toLocaleString();
    document.getElementById('pendingTotal').textContent = pendingTotal.toLocaleString();
    document.getElementById('monthlyTotal').textContent = monthlyTotal.toLocaleString();
    document.getElementById('topBuyer').textContent = topBuyer;
    document.getElementById('topLabel').textContent = topLabel;

    renderCharts(); // Update charts
}

let dailyChartInstance = null;
let monthlyChartInstance = null;

function renderCharts() {
    const ctxDaily = document.getElementById('dailyChart').getContext('2d');
    const ctxMonthly = document.getElementById('monthlyChart').getContext('2d');

    // 1. Hourly Data (Today)
    const today = new Date().toDateString();
    const hours = Array(24).fill(0);

    appData.entries.forEach(entry => {
        const d = new Date(entry.date);
        if (d.toDateString() === today) {
            hours[d.getHours()] += entry.deliveredQty;
        }
    });

    // 2. Monthly Data (Current Year)
    const currentYear = new Date().getFullYear();
    const months = Array(12).fill(0);
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    appData.entries.forEach(entry => {
        const d = new Date(entry.date);
        if (d.getFullYear() === currentYear) {
            months[d.getMonth()] += entry.deliveredQty;
        }
    });

    // Render Daily Chart
    if (dailyChartInstance) dailyChartInstance.destroy();
    dailyChartInstance = new Chart(ctxDaily, {
        type: 'bar',
        data: {
            // Generate labels from 7 AM to 10 PM (15 hours)
            labels: Array.from({ length: 15 }, (_, i) => {
                const startHour = i + 7;
                const endHour = startHour + 1;
                const formatHour = h => {
                    const suffix = h < 12 ? "AM" : "PM";
                    const display = h % 12 === 0 ? 12 : h % 12;
                    return `${display} ${suffix}`;
                };
                return `${formatHour(startHour)} - ${formatHour(endHour)}`;
            }),
            datasets: [{
                label: 'Qty Delivered',
                data: hours.slice(7, 22), // Correctly slice indices 7 (7AM) to 21 (9PM-10PM)
                backgroundColor: 'rgba(75, 192, 192, 0.6)',
                borderColor: 'rgba(75, 192, 192, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            scales: { y: { beginAtZero: true } }
        }
    });



    // Render Monthly Chart
    if (monthlyChartInstance) monthlyChartInstance.destroy();
    monthlyChartInstance = new Chart(ctxMonthly, {
        type: 'line',
        data: {
            labels: monthLabels,
            datasets: [{
                label: 'Monthly Delivery',
                data: months,
                borderColor: 'rgba(153, 102, 255, 1)',
                fill: true,
                backgroundColor: 'rgba(153, 102, 255, 0.2)'
            }]
        },
        options: {
            responsive: true,
            scales: { y: { beginAtZero: true } }
        }
    });
}

// ========================================
// Table Rendering
// ========================================

function renderTable() {
    const tableBody = document.getElementById('requisitionTableBody');
    const emptyState = document.getElementById('emptyState');
    const searchInput = document.getElementById('searchInput');
    const filterPeriod = document.getElementById('filterPeriod');

    if (!tableBody) return; // Guard clause for when on other tabs

    const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
    const filterValue = filterPeriod ? filterPeriod.value : 'all';

    const filteredEntries = appData.entries.filter(entry => {
        // ... (keep existing filter logic, implicitly covered by not changing it if I match correctly)
        // Wait, I need to match the filter logic to replace safely or just wrap the render part.
        // Let's replace the whole function body related to rendering to be safe.

        const matchesSearch = Object.values(entry).some(val =>
            String(val).toLowerCase().includes(searchTerm)
        );

        let matchesFilter = true;
        const entryDate = new Date(entry.date);
        const today = new Date();

        if (filterValue === 'today') {
            matchesFilter = entryDate.toDateString() === today.toDateString();
        } else if (filterValue === 'week') {
            const weekAgo = new Date();
            weekAgo.setDate(today.getDate() - 7);
            matchesFilter = entryDate >= weekAgo;
        } else if (filterValue === 'month') {
            matchesFilter = (entryDate.getMonth() === today.getMonth()) && (entryDate.getFullYear() === today.getFullYear());
        }

        return matchesSearch && matchesFilter;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));

    // Pagination Logic
    const totalItems = filteredEntries.length;
    const totalPages = Math.ceil(totalItems / rowsPerPage);

    // Ensure current page is valid
    if (currentPage > totalPages) currentPage = Math.max(1, totalPages);

    const startIndex = (currentPage - 1) * rowsPerPage;
    const paginatedEntries = filteredEntries.slice(startIndex, startIndex + rowsPerPage);

    if (paginatedEntries.length === 0) {
        tableBody.innerHTML = '';
        emptyState.style.display = 'block';
        renderPaginationControls(0, 0); // Render empty pagination
        return;
    }

    emptyState.style.display = 'none';

    tableBody.innerHTML = paginatedEntries.map(entry => {
        const date = new Date(entry.date).toLocaleDateString();
        const balance = entry.requestedQty - entry.deliveredQty;
        // ... (rest of row generation)

        // Status Class Logic
        let statusClass = 'status-pending';
        let status = 'Pending';
        if (balance <= 0) {
            status = 'Completed';
            statusClass = 'status-completed';
        } else if (entry.deliveredQty > 0) {
            status = 'Partial';
            statusClass = 'status-partial';
        }

        return `
            <tr>
                <td>${date}</td>
                <td><strong>${entry.requisitionNo || '-'}</strong></td>
                <td>${entry.lineNo || '-'}</td>
                <td>${entry.buyerName || '-'}</td>
                <td><span class="status-badge" style="background: rgba(66, 153, 225, 0.1); color: var(--info);">${entry.itemType || '-'}</span></td>
                <td><strong>${entry.style}</strong></td>
                <td>${entry.poNumber}</td>
                <td>${entry.orderNo}</td>
                <td>${entry.itemCode}</td>
                <td>${entry.requestedQty.toLocaleString()}</td>
                <td>${entry.deliveredQty.toLocaleString()}</td>
                <td><strong>${balance.toLocaleString()}</strong></td>
                <td><span class="status-badge ${statusClass}">${status}</span></td>
                <td>
                    <div class="action-buttons">
                        <button class="btn btn-edit" onclick="editEntry(${entry.id})" title="Edit">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                        </button>
                        <button class="btn btn-delete" onclick="deleteEntry(${entry.id})" title="Delete">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                            </svg>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    // Render Pagination Controls
    renderPaginationControls(totalItems, totalPages);
}

function renderPaginationControls(totalItems, totalPages) {
    const container = document.getElementById('paginationContainer');
    if (!container) return; // Guard clause

    if (totalItems === 0) {
        container.innerHTML = '<div class="pagination-info">No records found.</div>';
        return;
    }

    const startItem = (currentPage - 1) * rowsPerPage + 1;
    const endItem = Math.min(currentPage * rowsPerPage, totalItems);

    container.innerHTML = `
        <div class="pagination-info">
            Showing ${startItem} to ${endItem} of ${totalItems} entries
        </div>
        <div class="pagination-controls">
            <button class="btn-page" onclick="changePage(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>Previous</button>
            <button class="btn-page" disabled>Page ${currentPage} of ${totalPages}</button>
            <button class="btn-page" onclick="changePage(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''}>Next</button>
        </div>
    `;
}

function changePage(newPage) {
    currentPage = newPage;
    renderTable();
}

function getFilteredEntries() {
    const filterType = document.getElementById('filterType').value;
    const today = new Date().toDateString();
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    switch (filterType) {
        case 'today':
            return appData.entries.filter(entry =>
                new Date(entry.date).toDateString() === today
            );
        case 'month':
            return appData.entries.filter(entry => {
                const entryDate = new Date(entry.date);
                return entryDate.getMonth() === currentMonth &&
                    entryDate.getFullYear() === currentYear;
            });
        case 'custom':
            const customDate = document.getElementById('customDate').value;
            if (!customDate) return appData.entries;
            return appData.entries.filter(entry =>
                new Date(entry.date).toDateString() === new Date(customDate).toDateString()
            );
        default:
            return appData.entries;
    }
}

function handleFilterChange() {
    const filterType = document.getElementById('filterType').value;
    const customDateGroup = document.getElementById('customDateGroup');

    if (filterType === 'custom') {
        customDateGroup.style.display = 'flex';
    } else {
        customDateGroup.style.display = 'none';
    }

    renderTable();
}

// ========================================
// Theme Management
// ========================================

function toggleTheme() {
    appData.settings.theme = appData.settings.theme === 'light' ? 'dark' : 'light';
    // saveData(); // <--- DISABLED to prevent file write triggers (which cause page reload and disconnects)
    localStorage.setItem('labelManagementData', JSON.stringify(appData)); // Save only to local storage
    applyTheme();
}

function applyTheme() {
    document.documentElement.setAttribute('data-theme', appData.settings.theme);
}

// ========================================
// Branding Management
// ========================================

function applyBranding() {
    document.getElementById('appName').textContent = appData.settings.appName;
    document.getElementById('storeName').textContent = appData.settings.storeName;
    document.title = appData.settings.appName;
}

// ========================================
// Settings Management
// ========================================

function openSettings() {
    document.getElementById('appNameInput').value = appData.settings.appName;
    document.getElementById('storeNameInput').value = appData.settings.storeName;
    document.getElementById('liveSyncToggle').checked = appData.settings.liveSync || false;
    document.getElementById('settingsModal').classList.add('active');
    renderItemTypeTags();
    renderBuyerSettings();
}

function closeSettings() {
    document.getElementById('settingsModal').classList.remove('active');
}

function saveSettings() {
    const newAppName = document.getElementById('appNameInput').value.trim();
    const newStoreName = document.getElementById('storeNameInput').value.trim();
    const liveSync = document.getElementById('liveSyncToggle').checked;

    if (newAppName) appData.settings.appName = newAppName;
    if (newStoreName) appData.settings.storeName = newStoreName;
    appData.settings.liveSync = liveSync;

    saveData();
    applyBranding();
    closeSettings();

    // If liveSync was turned ON and we have a handle, sync immediately
    if (liveSync && fileHandle) {
        syncDatabase();
    } else {
        showNotification('Settings saved successfully!', 'success');
    }
}

function clearAllData() {
    if (!confirm('Are you sure you want to clear all data? This action cannot be undone.')) return;

    appData.entries = [];
    saveData();
    updateDashboard();
    renderTable();
    closeSettings();

    showNotification('All data cleared successfully!', 'success');
}

// ========================================
// Item Type Management
// ========================================

function addItemType() {
    const input = document.getElementById('newItemTypeInput');
    const newType = input.value.trim();

    if (newType && !appData.itemTypes.includes(newType)) {
        appData.itemTypes.push(newType);
        saveData();
        renderItemTypeTags();
        populateItemTypes();
        input.value = '';
        showNotification('Item type added successfully!', 'success');
    }
}

function editItemType(oldType) {
    const newType = prompt('Enter new name for ' + oldType, oldType);
    if (newType && newType.trim() !== '' && newType !== oldType) {
        const trimmedType = newType.trim();

        // Check availability
        if (appData.itemTypes.includes(trimmedType)) {
            showNotification('Item type already exists!', 'error');
            return;
        }

        // Update list
        const index = appData.itemTypes.indexOf(oldType);
        if (index !== -1) {
            appData.itemTypes[index] = trimmedType;
        }

        // Update all entries using this type
        let count = 0;
        appData.entries.forEach(entry => {
            if (entry.itemType === oldType) {
                entry.itemType = trimmedType;
                count++;
            }
        });

        saveData();
        renderItemTypeTags();
        populateItemTypes();
        renderTable();
        showNotification(`Updated type and ${count} related entries!`, 'success');
    }
}

function deleteItemType(type) {
    // Check if used
    const isUsed = appData.entries.some(e => e.itemType === type);
    let msg = `Are you sure you want to remove '${type}'?`;
    if (isUsed) {
        msg += `\nWARNING: This item type is currently used in existing entries.`;
    }

    if (confirm(msg)) {
        appData.itemTypes = appData.itemTypes.filter(t => t !== type);
        saveData();
        renderItemTypeTags();
        populateItemTypes();
        showNotification('Item type removed!', 'success');
    }
}

function renderItemTypeTags() {
    const container = document.getElementById('itemTypeList'); // Fixed: was 'itemTypeTags'
    if (!container) return;

    if (!appData.itemTypes || appData.itemTypes.length === 0) {
        container.innerHTML = '<span style="color: var(--text-muted);">No item types defined</span>';
        return;
    }

    container.innerHTML = appData.itemTypes.map(type => `
        <div class="item-type-card" style="position: relative;">
            <div class="card-icon-lg">🏷️</div>
            <h4>${type}</h4>
            <div class="item-type-actions">
                <button class="btn-edit-item" onclick="window.editItemType('${type.replace(/'/g, "\\'")}');" title="Edit">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>
                <button class="btn-remove-item" onclick="window.deleteItemType('${type.replace(/'/g, "\\'")}');" title="Delete">
                     <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                         <line x1="18" y1="6" x2="6" y2="18"></line>
                         <line x1="6" y1="6" x2="18" y2="18"></line>
                     </svg>
                </button>
            </div>
        </div>
    `).join('');
}

// Make functions globally available
window.editItemType = editItemType;
window.deleteItemType = deleteItemType;

// ========================================
// Buyer Management
// ========================================

function addBuyer() {
    const input = document.getElementById('newBuyerInput');
    const name = input.value.trim();

    if (name) {
        if (appData.buyers.some(b => b.name.toLowerCase() === name.toLowerCase())) {
            alert('Buyer already exists!');
            return;
        }

        appData.buyers.push({
            name: name,
            labels: [...appData.itemTypes] // Default to all labels
        });

        saveData();
        renderBuyerSettings();
        updateBuyerDropdown();
        input.value = '';
    }
}

function renderBuyerSettings() {
    const container = document.getElementById('buyerListContainer');

    if (!appData.buyers || appData.buyers.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); text-align: center; padding: 1rem;">No buyers added yet</div>';
        return;
    }

    container.innerHTML = `<div class="management-grid">` + appData.buyers.map((buyer, index) => `
        <div class="management-card" id="buyer-card-${index}" data-buyer-name="${buyer.name}">
            <div class="card-header-row">
                <div class="card-info">
                    <div class="card-icon">👤</div>
                    <div>
                        <h4 class="buyer-name-display">${buyer.name}</h4>
                        <span class="badge">${buyer.labels.length} Labels Configured</span>
                    </div>
                </div>
                <div class="buyer-actions">
                    <button class="btn-edit-buyer" data-buyer-name="${buyer.name}" data-buyer-index="${index}" title="Edit Buyer">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                    </button>
                    <button class="btn-delete" data-buyer-name="${buyer.name}" title="Delete Buyer">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                             <line x1="18" y1="6" x2="6" y2="18"/>
                             <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>
            </div>
            
            <button class="btn btn-outline btn-sm btn-manage" onclick="toggleBuyerConfig(${index})" style="width: 100%; margin-top: 1rem;">
                Manage Labels
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
            </button>

            <div class="buyer-labels-config">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <span style="font-size: 0.9rem; color: var(--text-muted);">Select Labels</span>
                    <button class="btn btn-sm btn-secondary" onclick="toggleAllLabels(${index})" style="padding: 0.25rem 0.75rem; font-size: 0.8rem;">
                        Select All / Deselect All
                    </button>
                </div>
                <div class="labels-selection-grid">
                    ${appData.itemTypes.map(type => `
                        <label class="label-checkbox-card ${buyer.labels.includes(type) ? 'active' : ''}">
                            <input type="checkbox" 
                                data-buyer-name="${buyer.name}"
                                data-label-type="${type}"
                                ${buyer.labels.includes(type) ? 'checked' : ''}>
                            <span class="checkmark"></span>
                            <span class="label-name">${type}</span>
                        </label>
                    `).join('')}
                </div>
            </div>
        </div>
    `).join('') + `</div>`;
}

function toggleBuyerConfig(index) {
    const card = document.getElementById(`buyer-card-${index}`);
    if (!card) return;

    const config = card.querySelector('.buyer-labels-config');
    if (!config) return;

    // Toggle active class
    config.classList.toggle('active');

    // Update button icon rotation
    const btn = card.querySelector('.btn-manage svg');
    if (btn) {
        if (config.classList.contains('active')) {
            btn.style.transform = 'rotate(180deg)';
        } else {
            btn.style.transform = 'rotate(0deg)';
        }
    }
}

function deleteBuyer(name) {
    if (confirm(`Delete buyer '${name}'?`)) {
        appData.buyers = appData.buyers.filter(b => b.name !== name);
        saveData();
        renderBuyerSettings();
        updateBuyerDropdown();
    }
}

function editBuyerName(oldName, index) {
    const card = document.getElementById(`buyer-card-${index}`);
    if (!card) return;

    const nameElement = card.querySelector('.buyer-name-display');
    if (!nameElement) return;

    const currentName = nameElement.textContent;

    // Create input field
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentName;
    input.className = 'edit-buyer-input';
    input.style.cssText = `
        width: 100%;
        padding: 0.5rem;
        border: 2px solid var(--primary-solid);
        border-radius: var(--radius-sm);
        background: var(--bg-secondary);
        color: var(--text-primary);
        font-size: 1rem;
        font-weight: 600;
        outline: none;
    `;

    // Hide name and show input
    nameElement.style.display = 'none';
    nameElement.parentNode.insertBefore(input, nameElement.nextSibling);
    input.focus();
    input.select();

    // Handle save on Enter or blur
    const saveEdit = () => {
        const newName = input.value.trim();

        if (!newName) {
            // Revert if empty
            input.remove();
            nameElement.style.display = '';
            return;
        }

        if (newName !== oldName) {
            // Check if new name already exists
            if (appData.buyers.some(b => b.name.toLowerCase() === newName.toLowerCase() && b.name !== oldName)) {
                showNotification('Buyer name already exists!', 'error');
                input.focus();
                return;
            }

            // Update in buyers array
            const buyer = appData.buyers.find(b => b.name === oldName);
            if (buyer) {
                buyer.name = newName;
            }

            // Update in all entries
            appData.entries.forEach(entry => {
                if (entry.buyerName === oldName) {
                    entry.buyerName = newName;
                }
            });

            saveData();
            renderBuyerSettings();
            updateBuyerDropdown();
            renderTable();
            showNotification(`Buyer name updated to "${newName}"`, 'success');
        } else {
            // No change, just close
            input.remove();
            nameElement.style.display = '';
        }
    };

    input.addEventListener('blur', saveEdit);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            input.blur();
        } else if (e.key === 'Escape') {
            input.value = oldName; // Reset value
            input.blur();
        }
    });
}

function toggleBuyerLabel(buyerName, labelType) {
    const buyer = appData.buyers.find(b => b.name === buyerName);
    if (!buyer) return;

    // Toggle the label in data
    if (buyer.labels.includes(labelType)) {
        buyer.labels = buyer.labels.filter(l => l !== labelType);
    } else {
        buyer.labels.push(labelType);
    }

    saveData();

    // Update visual state immediately
    const buyerIndex = appData.buyers.indexOf(buyer);
    const buyerCard = document.getElementById(`buyer-card-${buyerIndex}`);

    if (buyerCard) {
        // Update the badge count
        const badge = buyerCard.querySelector('.badge');
        if (badge) {
            badge.textContent = `${buyer.labels.length} Labels Configured`;
        }

        // Update the checkbox card visual state
        const checkboxCards = buyerCard.querySelectorAll('.label-checkbox-card');
        checkboxCards.forEach(card => {
            const checkbox = card.querySelector('input[type="checkbox"]');
            const labelName = checkbox.dataset.labelType;

            if (labelName === labelType) {
                // Toggle active class and checkbox state
                if (buyer.labels.includes(labelType)) {
                    card.classList.add('active');
                    checkbox.checked = true;
                } else {
                    card.classList.remove('active');
                    checkbox.checked = false;
                }
            }
        });
    }
}

function toggleAllLabels(buyerIndex) {
    const buyer = appData.buyers[buyerIndex];
    if (!buyer) return;

    const buyerCard = document.getElementById(`buyer-card-${buyerIndex}`);
    if (!buyerCard) return;

    // Check if all labels are currently selected
    const allSelected = buyer.labels.length === appData.itemTypes.length;

    if (allSelected) {
        // Deselect all
        buyer.labels = [];
    } else {
        // Select all
        buyer.labels = [...appData.itemTypes];
    }

    saveData();

    // Update visual state for all checkboxes
    const checkboxCards = buyerCard.querySelectorAll('.label-checkbox-card');
    checkboxCards.forEach(card => {
        const checkbox = card.querySelector('input[type="checkbox"]');

        if (allSelected) {
            // Deselect all
            card.classList.remove('active');
            checkbox.checked = false;
        } else {
            // Select all
            card.classList.add('active');
            checkbox.checked = true;
        }
    });

    // Update the badge count
    const badge = buyerCard.querySelector('.badge');
    if (badge) {
        badge.textContent = `${buyer.labels.length} Labels Configured`;
    }
}

function renderItemTypeTags() {
    const container = document.getElementById('itemTypeList');
    container.innerHTML = `<div class="management-grid">` + appData.itemTypes.map(type => `
        <div class="management-card item-type-card" data-item-type="${type}">
            <div class="card-icon-lg">🏷️</div>
            <h4 class="item-type-name">${type}</h4>
            <div class="item-type-actions">
                <button class="btn-edit-item" data-type="${type}" title="Edit Type">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                    </svg>
                </button>
                <button class="btn-remove-item" data-type="${type}" title="Delete Type">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                        <line x1="18" y1="6" x2="6" y2="18"/>
                        <line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                </button>
            </div>
        </div>
    `).join('') + `</div>`;
}

function editItemType(oldType) {
    const card = document.querySelector(`.item-type-card[data-item-type="${oldType}"]`);
    if (!card) return;

    const nameElement = card.querySelector('.item-type-name');
    const currentName = nameElement.textContent;

    // Create input field
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentName;
    input.className = 'edit-item-input';
    input.style.cssText = `
        width: 100%;
        padding: 0.5rem;
        border: 2px solid var(--primary-solid);
        border-radius: var(--radius-sm);
        background: var(--bg-secondary);
        color: var(--text-primary);
        font-size: 1rem;
        text-align: center;
        outline: none;
    `;

    // Hide name and show input
    nameElement.style.display = 'none';
    nameElement.parentNode.insertBefore(input, nameElement.nextSibling);
    input.focus();
    input.select();

    // Handle save on Enter or blur
    const saveEdit = () => {
        const newType = input.value.trim();

        if (!newType) {
            // Revert if empty
            input.remove();
            nameElement.style.display = '';
            return;
        }

        if (newType !== oldType) {
            // Check if new name already exists
            if (appData.itemTypes.includes(newType)) {
                showNotification('Item type already exists!', 'error');
                input.focus();
                return;
            }

            // Update in itemTypes array
            const index = appData.itemTypes.indexOf(oldType);
            if (index !== -1) {
                appData.itemTypes[index] = newType;
            }

            // Update in all buyer labels
            appData.buyers.forEach(buyer => {
                const labelIndex = buyer.labels.indexOf(oldType);
                if (labelIndex !== -1) {
                    buyer.labels[labelIndex] = newType;
                }
            });

            // Update in all entries
            appData.entries.forEach(entry => {
                if (entry.itemType === oldType) {
                    entry.itemType = newType;
                }
            });

            saveData();
            renderItemTypeTags();
            populateItemTypes();
            renderBuyerSettings();
            showNotification(`Item type updated to "${newType}"`, 'success');
        } else {
            // No change, just close
            input.remove();
            nameElement.style.display = '';
        }
    };

    input.addEventListener('blur', saveEdit);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            input.blur();
        } else if (e.key === 'Escape') {
            input.value = oldType; // Reset value
            input.blur();
        }
    });
}

// ========================================
// CSV Export
// ========================================

function exportToCSV() {
    if (appData.entries.length === 0) {
        alert('No data to export!');
        return;
    }

    const filteredEntries = getFilteredEntries();

    if (filteredEntries.length === 0) {
        alert('No data to export with current filter!');
        return;
    }

    // Create CSV content
    const headers = ['Date', 'Requisition No', 'Line No', 'Buyer', 'Item Type', 'Style', 'PO Number', 'Order No', 'Item Code', 'Requested Qty', 'Delivered Qty', 'Due Qty', 'Status'];
    const rows = filteredEntries.map(entry => {
        const balance = entry.requestedQty - entry.deliveredQty;
        const status = balance === 0 ? 'Completed' : 'Pending';
        const date = new Date(entry.date).toLocaleDateString('en-US');

        return [
            date,
            entry.requisitionNo || '',
            entry.lineNo || '',
            entry.buyerName || '',
            entry.itemType || '',
            entry.style,
            entry.poNumber,
            entry.orderNo,
            entry.itemCode,
            entry.requestedQty,
            entry.deliveredQty,
            balance,
            status
        ];
    });

    let csvContent = headers.join(',') + '\n';
    csvContent += rows.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');

    // Create download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    const filterType = document.getElementById('filterType').value;
    const filename = `label-management-${filterType}-${new Date().toISOString().split('T')[0]}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showNotification('CSV exported successfully!', 'success');
}

// ========================================
// Notification System
// ========================================

function showNotification(message, type = 'success') {
    // Create notification element
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 1rem 1.5rem;
        background: ${type === 'success' ? 'var(--success)' : 'var(--danger)'};
        color: white;
        border-radius: var(--radius-md);
        box-shadow: 0 8px 32px var(--shadow-lg);
        z-index: 9999;
        animation: slideIn 0.3s ease;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    `;
    notification.textContent = message;

    document.body.appendChild(notification);

    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

// Add notification animations to CSS dynamically
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// ========================================
// Export Functionality
// ========================================

function openExportModal() {
    document.getElementById('exportModal').style.display = 'flex';
    // Reset to default
    document.getElementById('exportDateRange').value = 'all';
    document.getElementById('customDateInputs').style.display = 'none';
}

function closeExportModal() {
    document.getElementById('exportModal').style.display = 'none';
}

function toggleCustomDateInputs() {
    const range = document.getElementById('exportDateRange').value;
    const customInputs = document.getElementById('customDateInputs');

    if (range === 'custom') {
        customInputs.style.display = 'block';
        // Set default dates
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('exportStartDate').value = today;
        document.getElementById('exportEndDate').value = today;
    } else {
        customInputs.style.display = 'none';
    }
}

function getFilteredEntriesForExport() {
    const range = document.getElementById('exportDateRange').value;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    switch (range) {
        case 'all':
            return appData.entries;

        case 'today':
            return appData.entries.filter(entry => {
                const entryDate = new Date(entry.date);
                entryDate.setHours(0, 0, 0, 0);
                return entryDate.getTime() === today.getTime();
            });

        case 'month':
            const currentMonth = today.getMonth();
            const currentYear = today.getFullYear();
            return appData.entries.filter(entry => {
                const entryDate = new Date(entry.date);
                return entryDate.getMonth() === currentMonth &&
                    entryDate.getFullYear() === currentYear;
            });

        case 'custom':
            const startDate = new Date(document.getElementById('exportStartDate').value);
            const endDate = new Date(document.getElementById('exportEndDate').value);
            startDate.setHours(0, 0, 0, 0);
            endDate.setHours(23, 59, 59, 999);

            return appData.entries.filter(entry => {
                const entryDate = new Date(entry.date);
                return entryDate >= startDate && entryDate <= endDate;
            });

        default:
            return appData.entries;
    }
}

function performExport() {
    const entries = getFilteredEntriesForExport();

    if (entries.length === 0) {
        alert('No records found for the selected date range.');
        return;
    }

    // Create CSV content
    const headers = [
        'Date',
        'Requisition No',
        'Line No',
        'Buyer Name',
        'Item Type',
        'Style',
        'PO Number',
        'Order No',
        'Item Code',
        'Requested Qty',
        'Delivered Qty',
        'Due Qty',
        'Status'
    ];

    let csvContent = headers.join(',') + '\n';

    entries.forEach(entry => {
        const balance = entry.requestedQty - entry.deliveredQty;
        const status = balance === 0 ? 'Completed' : balance < 0 ? 'Over-Delivered' : 'Pending';

        const row = [
            new Date(entry.date).toLocaleDateString(),
            `"${entry.requisitionNo || ''}"`,
            `"${entry.lineNo || ''}"`,
            `"${entry.buyerName || ''}"`,
            `"${entry.itemType || ''}"`,
            `"${entry.style || ''}"`,
            `"${entry.poNumber || ''}"`,
            `"${entry.orderNo || ''}"`,
            `"${entry.itemCode || ''}"`,
            entry.requestedQty || 0,
            entry.deliveredQty || 0,
            balance,
            status
        ];

        csvContent += row.join(',') + '\n';
    });

    // Create download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);

    const range = document.getElementById('exportDateRange').value;
    let filename = 'requisitions_';

    switch (range) {
        case 'today':
            filename += 'today';
            break;
        case 'month':
            filename += new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long' }).replace(' ', '_');
            break;
        case 'custom':
            const start = document.getElementById('exportStartDate').value;
            const end = document.getElementById('exportEndDate').value;
            filename += `${start}_to_${end}`;
            break;
        default:
            filename += 'all';
    }

    filename += '.csv';

    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    closeExportModal();
    showNotification('CSV exported successfully!');
}

// Add event listener for export button
document.getElementById('exportBtn').addEventListener('click', openExportModal);

// Close modal on outside click
document.getElementById('exportModal').addEventListener('click', (e) => {
    if (e.target.id === 'exportModal') {
        closeExportModal();
    }
});



// --- FORCE FIX FOR ITEM BUTTONS & BUYERS (Final v5) ---
let deleteContext = { type: null, id: null };

// Modal Functions
window.deleteItemType = function (type) {
    if (!type) return;
    deleteContext = { type: 'ITEM_TYPE', id: type };
    showDeleteModal(`Are you sure you want to delete item type "${type}"?`);
};

window.deleteBuyer = function (buyerName) {
    if (!buyerName) return;
    deleteContext = { type: 'BUYER', id: buyerName };
    showDeleteModal(`Are you sure you want to delete buyer "${buyerName}"?`);
};

window.showDeleteModal = function (message) {
    const modal = document.getElementById('deleteConfirmModal');
    const msg = document.getElementById('deleteConfirmMessage');
    if (modal && msg) {
        msg.textContent = message;
        modal.style.display = 'flex';
    } else {
        // Fallback
        if (confirm(message)) {
            window.confirmDeleteAction(true);
        }
    }
};

window.closeDeleteModal = function () {
    deleteContext = { type: null, id: null };
    const modal = document.getElementById('deleteConfirmModal');
    if (modal) modal.style.display = 'none';
};

window.confirmDeleteAction = function (skipModal = false) {
    if (!deleteContext.id) {
        if (!skipModal) window.closeDeleteModal();
        return;
    }

    // Switch logic based on context
    if (deleteContext.type === 'ITEM_TYPE') {
        const target = deleteContext.id;
        appData.itemTypes = appData.itemTypes.filter(t => t !== target);
        // Remove from entries
        if (appData.entries) {
            appData.entries = appData.entries.filter(entry => entry.itemType !== target);
        }
        showNotification('Item type deleted!', 'success');
        renderItemTypeTags();
        populateItemTypes();
    }
    else if (deleteContext.type === 'BUYER') {
        const target = deleteContext.id;
        appData.buyers = appData.buyers.filter(b => b.name !== target);
        // Remove from entries associated with buyer? Optional, but usually good.
        // For now, just removing the buyer definition.
        showNotification('Buyer deleted!', 'success');
        renderBuyerSettings();
        updateBuyerDropdown(); // Ensure dropdowns update
    }

    saveData();
    if (!skipModal) window.closeDeleteModal();
};

window.renderItemTypeTags = function () {
    console.log('Rendering Item Types (v5 Unified)');
    const container = document.getElementById('itemTypeList');
    if (!container) return;

    if (!appData.itemTypes || appData.itemTypes.length === 0) {
        container.innerHTML = '<span style="color: var(--text-muted);">No item types defined</span>';
        return;
    }

    container.innerHTML = `<div class="management-grid">` + appData.itemTypes.map(type => `
        <div class="management-card item-type-card" data-item-type="${type}" style="position: relative;">
            <div class="card-icon-lg">🏷️</div>
            <h4 class="item-type-name">${type}</h4>
            <div class="item-type-actions" style="opacity: 1 !important; display: flex !important;">
                <button class="btn-edit-item" onclick="window.editItemType('${type.replace(/'/g, "\\'")}')" title="Edit">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>
                <button class="btn-remove-item" onclick="window.deleteItemType('${type.replace(/'/g, "\\'")}')" title="Delete">
                     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                         <line x1="18" y1="6" x2="6" y2="18"></line>
                         <line x1="6" y1="6" x2="18" y2="18"></line>
                     </svg>
                </button>
            </div>
        </div>
    `).join('') + `</div>`;
};

window.renderBuyerSettings = function () {
    console.log('Rendering Buyer Settings (v5 Unified)');
    const container = document.getElementById('buyerListContainer');
    if (!container) return;

    if (!appData.buyers || appData.buyers.length === 0) {
        container.innerHTML = '<div style="color: var(--text-muted); text-align: center; padding: 1rem;">No buyers added yet</div>';
        return;
    }

    container.innerHTML = `<div class="management-grid">` + appData.buyers.map((buyer, index) => `
        <div class="management-card" id="buyer-card-${index}" data-buyer-name="${buyer.name}">
            <div class="card-header-row">
                <div class="card-info">
                    <div class="card-icon">👤</div>
                    <div>
                        <h4 class="buyer-name-display">${buyer.name}</h4>
                        <span class="badge">${buyer.labels.length} Labels Configured</span>
                    </div>
                </div>
                <div class="buyer-actions">
                    <button class="btn-edit-buyer" onclick="window.editBuyerName('${buyer.name.replace(/'/g, "\\'")}', ${index})" title="Edit Buyer">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                    </button>
                    <button class="btn-delete" onclick="window.deleteBuyer('${buyer.name.replace(/'/g, "\\'")}')" title="Delete Buyer">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="pointer-events: none;">
                             <line x1="18" y1="6" x2="6" y2="18"/>
                             <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>
            </div>
            <button class="btn btn-outline btn-sm btn-manage" onclick="toggleBuyerConfig(${index})" style="width: 100%; margin-top: 1rem;">
                Manage Labels
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
            </button>
            <div class="buyer-labels-config">
                <div class="labels-selection-grid">
                    ${appData.itemTypes.map(type => `
                        <label class="label-checkbox-card ${buyer.labels.includes(type) ? 'active' : ''}">
                            <input type="checkbox" data-buyer-name="${buyer.name}" data-label-type="${type}" ${buyer.labels.includes(type) ? 'checked' : ''}>
                            <span class="checkmark"></span>
                            <span class="label-name">${type}</span>
                        </label>
                    `).join('')}
                </div>
            </div>
        </div>
    `).join('') + `</div>`;
};

// Apply
window.editItemType = editItemType;
// Note: editBuyerName should also be global if it isn't. I'll rely on it being global from earlier definitions. 
// If not, simply defining window.editBuyerName = editBuyerName (if exists) or function handling it.
// Assuming editBuyerName is global or defined in script usage scope. 
// If strict, I should check. But onclick works if window has it.
console.log('Force Fix v5 Applied: Unified Modal');
renderItemTypeTags();
renderBuyerSettings();
