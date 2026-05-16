/**
 * MRR Manager Pro - Main Script
 * Handles data persistence via File System Access API, UI rendering, and business logic.
 */

// --- State Management ---
let fileHandle = null;
let backupFileHandle = null; // New state for backup store
let mrrData = {
    mrrs: [],
    settings: {
        lastMrrNo: 1043,
        backupSettings: {
            enabled: true,
            times: ['08:00', '13:00'],
            lastBackup: null
        }
    },
    masterData: {
        buyers: [],
        suppliers: [],
        receivers: [],
        items: []
    },
    users: [] // Store hashed credentials here
};

let currentUser = null; // Will store { username, role }

let currentSort = {
    column: 'date',
    order: 'desc' // 'asc' or 'desc'
};

let pagination = {
    page: 1,
    limit: 10
};

// --- Tribute Notification Configuration ---
/**
 * HOW TO CONFIGURE TRIBUTE NOTIFICATION:
 * 
 * 1. TRIBUTE_INTERVAL_MS: How many time to come.
 *    - Controls the gap between appearances. 
 *    - e.g., 30000 = appears every 30 seconds.
 * 
 * 2. TRIBUTE_DISPLAY_MS: How many time keep.
 *    - Controls how long the notification stays visible on screen.
 *    - e.g., 10000 = stays for 10 seconds before auto-closing.
 * 
 * 3. TRIBUTE_EXIT_ANIM_MS: How many time take to go out.
 *    - Controls the duration of the slide-out animation.
 *    - e.g., 400 = takes 0.4 seconds to disappear.
 * 
 * 4. TRIBUTE_IN_ANIM_MS: Entrance animation time.
 *    - Controls the duration of the slide-in animation.
 *    - e.g., 300 = takes 0.3 seconds to appear.
 */
const TRIBUTE_GAP_MS = 30000;    // REAPPEAR GAP after manual dismissal
const TRIBUTE_EXIT_ANIM_MS = 1000;   // EXIT ANIMATION TIME (1 sec)
const TRIBUTE_IN_ANIM_MS = 1000;    // ENTRANCE ANIMATION TIME (1 sec)

// --- DOM Elements ---
const dom = {
    connectBtn: document.getElementById('connectBtn'),
    connectionStatus: document.getElementById('connectionStatus'),
    addMrrBtn: document.getElementById('addMrrBtn'),
    importBtn: document.getElementById('importBtn'),
    exportBtn: document.getElementById('exportBtn'),
    searchInput: document.getElementById('searchInput'),
    monthFilter: document.getElementById('monthFilter'),
    monthFilterTrigger: document.getElementById('monthFilterTrigger'),
    monthFilterMenu: document.getElementById('monthFilterMenu'),
    mrrTableBody: document.getElementById('mrrTableBody'),
    modal: document.getElementById('mrrModal'),
    closeModal: document.getElementById('closeModal'),
    cancelBtn: document.getElementById('cancelBtn'),
    mrrForm: document.getElementById('mrrForm'),
    modalTitle: document.getElementById('modalTitle'),
    totalMrrs: document.getElementById('totalMrrs'),
    totalItems: document.getElementById('totalItems'),
    monthCount: document.getElementById('monthCount'),
    csvFileInput: document.getElementById('csvFileInput'),
    notificationContainer: document.getElementById('notificationContainer'),
    // Pagination Elements
    rowsPerPage: document.getElementById('rowsPerPage'),
    prevPageBtn: document.getElementById('prevPageBtn'),
    nextPageBtn: document.getElementById('nextPageBtn'),
    paginationInfo: document.getElementById('paginationInfo'),
    pageNumbers: document.getElementById('pageNumbers'),
    importDateModal: document.getElementById('importDateModal'),
    csvDateFormat: document.getElementById('csvDateFormat'),
    startImportBtn: document.getElementById('startImportBtn'),
    cancelImportBtn: document.getElementById('cancelImportBtn'),
    closeImportModal: document.getElementById('closeImportModal'),
    loginOverlay: document.getElementById('loginOverlay'),
    loginForm: document.getElementById('loginForm'),
    loginUser: document.getElementById('loginUser'),
    loginPass: document.getElementById('loginPass'),
    appContainer: document.querySelector('.app-container'),
    logoutBtn: document.getElementById('logoutBtn'), // Added logout button
    appTitle: document.getElementById('appTitle'),
    settingsForm: document.getElementById('generalSettingsForm'),
    passwordForm: document.getElementById('passwordSettingsForm'),
    appNameInput: document.getElementById('appNameInput'),
    lastMrrNoInput: document.getElementById('lastMrrNoInput'),
    currentPass: document.getElementById('currentPass'),
    newPass: document.getElementById('newPass'),
    confirmPass: document.getElementById('confirmPass'),
    userManagementCard: document.getElementById('userManagementCard'),
    createUserForm: document.getElementById('createUserForm'),
    newUsername: document.getElementById('newUsername'),
    newUserPass: document.getElementById('newUserPass'),
    newUserRole: document.getElementById('newUserRole'),
    userListBody: document.getElementById('userListBody'),
    switchDbBtn: document.getElementById('switchDbBtn'),
    dbNameDisplay: document.getElementById('dbNameDisplay'),
    factoryResetBtn: document.getElementById('factoryResetBtn'),
    loginConnectBtn: document.getElementById('loginConnectBtn'),
    loginConnectFolderBtn: document.getElementById('loginConnectFolderBtn'),
    connectFolderBtn: document.getElementById('connectFolderBtn'),
    jsonFileInput: document.getElementById('jsonFileInput'),
    // Backup Elements
    setupBackupBtn: document.getElementById('setupBackupBtn'),
    backupStatusDot: document.getElementById('backupStatusDot'),
    backupFileStatus: document.getElementById('backupFileStatus'),
    backupTimeList: document.getElementById('backupTimeList'),
    newBackupTime: document.getElementById('newBackupTime'),
    addBackupTimeBtn: document.getElementById('addBackupTimeBtn'),
    backupHistoryBody: document.getElementById('backupHistoryBody'),
    // User Profile Elements
    userProfileHeader: document.getElementById('userProfileHeader'),
    userNameDisplay: document.getElementById('userNameDisplay'),
    userAvatar: document.getElementById('userAvatar')
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Core DOM & UI (Always run first)
    try {
        initEventListeners();
        initClearButtons();
        initTabs();
        initSettingsTabs();
        updateAppBranding();

        // Add listener for login-screen connect button specifically (redundant but safe)
        const loginConn = document.getElementById('loginConnectBtn');
        if (loginConn) {
            loginConn.addEventListener('click', connectDatabase);
        }
    } catch (e) {
        console.error('UI Init Error:', e);
    }

    // 2. Data persistence (Async)
    try {
        await initDB();
    } catch (e) {
        console.error('DB Init Error:', e);
    }

    try {
        await checkAutoConnect();
        // Note: backup reconnect is handled inside checkAutoConnect and restoreSession
    } catch (e) {
        console.error('AutoConnect Error:', e);
    }

    // 3. Auth Setup
    try {
        // Ensure at least a default state for mrrData if autoConnect failed
        if (!mrrData || !mrrData.users) {
            mrrData = Object.assign({
                mrrs: [],
                settings: { lastMrrNo: 1043 },
                masterData: { buyers: [], suppliers: [], receivers: [], items: [] },
                users: []
            }, mrrData || {});
        }

        await initializeAdmin();
        initAuth();
        initBackupSystem(); // Initialize backup check interval
    } catch (e) {
        console.error('Auth Init Error:', e);
    }

    // 4. Initial Render
    try {
        updateDashboard();
    } catch (e) {
        console.error('Dashboard Update Error:', e);
    }

    // Secondary warnings for non-secure contexts
    if (!window.isSecureContext && window.location.protocol === 'file:') {
        setTimeout(() => {
            showNotification('Running via file://: Use "Connect Database" to begin.', 'info');
        }, 1500);
    }
});

function initTabs() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.tab;
            switchTab(target);
        });
    });
}

function switchTab(tabId) {
    // Update buttons
    document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
    });

    // Update content
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });

    if (tabId === 'dashboard') {
        document.getElementById('dashboardView').classList.add('active');
        updateDashboard();
    } else if (tabId === 'settings') {
        document.getElementById('settingsView').classList.add('active');
        populateSettings();
    } else {
        document.getElementById('mrrTableView').classList.add('active');
        renderTable();
    }
}

function initEventListeners() {
    // Database Connection
    dom.connectBtn.addEventListener('click', connectDatabase);
    if (dom.connectFolderBtn) dom.connectFolderBtn.addEventListener('click', connectFolder);
    if (dom.loginConnectBtn) dom.loginConnectBtn.addEventListener('click', connectDatabase);
    if (dom.loginConnectFolderBtn) dom.loginConnectFolderBtn.addEventListener('click', connectFolder);

    // Modal Controls
    dom.addMrrBtn.addEventListener('click', () => openModal());
    dom.closeModal.addEventListener('click', closeModal);
    // Explicitly handle cancel button to ensure it works
    dom.cancelBtn.addEventListener('click', (e) => {
        e.preventDefault();
        closeModal();
    });
    window.addEventListener('click', (e) => {
        if (e.target === dom.modal) closeModal();
    });

    // Form Submission
    // Note: We handle submit specifically to prevent reload
    // --- Form Interaction & Auto-fill ---
    if (dom.challanNo) {
        dom.challanNo.addEventListener('blur', () => {
            const challan = dom.challanNo.value.trim();
            if (!challan) return;

            // Find the most recent entry with this challan
            const previous = [...mrrData.mrrs]
                .filter(m => m.challanNo === challan)
                .sort((a, b) => new Date(b.date) - new Date(a.date))[0];

            if (previous) {
                // Auto-fill fields if they are empty
                const fieldsToFill = ['buyerName', 'supplierName', 'receiver', 'rackLocation', 'orderNo'];
                let filledCount = 0;
                fieldsToFill.forEach(field => {
                    const el = document.getElementById(field);
                    if (el && !el.value && previous[field]) {
                        el.value = previous[field];
                        filledCount++;
                    }
                });
                if (filledCount > 0) {
                    showNotification(`Auto-filled ${filledCount} fields from previous record of this challan.`, 'success');
                }
            }
        });
    }

    dom.mrrForm.addEventListener('submit', (e) => {
        e.preventDefault();
        handleFormSubmit(e);
    });

    // Add "Save & Add Another" button logic if not already present
    // We'll add this button dynamically in the HTML or JS below

    // Filters & Search
    dom.searchInput.addEventListener('input', () => {
        pagination.page = 1; // Reset to page 1 on search
        renderTable();
    });
    dom.monthFilterTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        dom.monthFilterTrigger.classList.toggle('active');
        dom.monthFilterMenu.classList.toggle('active');
    });

    // CSV Actions
    dom.exportBtn.addEventListener('click', exportToCSV);
    // CSV Import (Date Format Flow)
    dom.importBtn.addEventListener('click', () => {
        if (!currentUser || currentUser.role !== 'admin') {
            showNotification('Permission denied: Only admins can import CSV.', 'error');
            return;
        }
        if (!fileHandle) {
            showNotification('Please connect database first.', 'error');
            return;
        }
        dom.importDateModal.classList.add('active');
    });

    dom.startImportBtn.addEventListener('click', () => {
        dom.importDateModal.classList.remove('active');
        dom.csvFileInput.click();
    });

    dom.cancelImportBtn.addEventListener('click', () => {
        dom.importDateModal.classList.remove('active');
    });

    dom.closeImportModal.addEventListener('click', () => {
        dom.importDateModal.classList.remove('active');
    });

    dom.csvFileInput.addEventListener('change', handleCSVImport);

    // Add 'Save & Add Another' Button support
    const saveNextBtn = document.getElementById('saveNextBtn');
    if (saveNextBtn) {
        saveNextBtn.addEventListener('click', async () => {
            // Validate form manually since it's a button click, not submit
            if (dom.mrrForm.checkValidity()) {
                await handleFormSubmit(null, true); // true = keep open
            } else {
                dom.mrrForm.reportValidity();
            }
        });
    }

    // Sorting Handlers
    document.querySelectorAll('th[data-sort]').forEach(th => {
        th.addEventListener('click', () => {
            handleSort(th.dataset.sort);
        });
    });

    // Pagination Handlers
    dom.rowsPerPage.addEventListener('change', (e) => {
        pagination.limit = e.target.value === 'all' ? Infinity : parseInt(e.target.value);
        pagination.page = 1; // Reset to page 1
        renderTable();
    });

    dom.prevPageBtn.addEventListener('click', () => {
        if (pagination.page > 1) {
            pagination.page--;
            renderTable();
        }
    });

    dom.nextPageBtn.addEventListener('click', () => {
        // Validation happens in render, but safe to just incr
        pagination.page++;
        renderTable();
    });
    dom.passwordForm.addEventListener('submit', handlePasswordChange);
    dom.settingsForm.addEventListener('submit', handleSettingsSave);
    dom.createUserForm.addEventListener('submit', handleUserCreate);
    if (dom.logoutBtn) dom.logoutBtn.addEventListener('click', handleLogout); // Added logout listener

    // Fallback JSON Input
    if (dom.jsonFileInput) dom.jsonFileInput.addEventListener('change', handleFallbackJSONImport);

    // Data Management    if (dom.switchDbBtn) dom.switchDbBtn.addEventListener('click', handleSwitchDatabase);
    if (dom.factoryResetBtn) dom.factoryResetBtn.addEventListener('click', handleFactoryReset);

    // Backup Listeners
    if (dom.setupBackupBtn) dom.setupBackupBtn.addEventListener('click', () => {
        if (!currentUser || currentUser.role !== 'admin') {
            showNotification('Permission denied: Only admins can configure backups.', 'error');
            return;
        }
        setupBackupFile();
    });
    if (dom.addBackupTimeBtn) dom.addBackupTimeBtn.addEventListener('click', () => {
        if (!currentUser || currentUser.role !== 'admin') {
            showNotification('Permission denied: Only admins can add backup times.', 'error');
            return;
        }
        const time = dom.newBackupTime.value;
        if (!time) return;
        if (mrrData.settings.backupSettings.times.includes(time)) {
            showNotification('This time is already in your schedule.', 'warning');
            return;
        }
        mrrData.settings.backupSettings.times.push(time);
        mrrData.settings.backupSettings.times.sort();
        populateBackupSchedule();
        saveData();
        dom.newBackupTime.value = '';
    });
}

function initClearButtons() {
    const wrappers = document.querySelectorAll('.input-wrapper');

    wrappers.forEach(wrapper => {
        const input = wrapper.querySelector('input, textarea');
        const clearBtn = wrapper.querySelector('.clear-btn');

        if (!input || !clearBtn) return;

        // Function to toggle visibility
        const toggleBtn = () => {
            if (input.value.length > 0) {
                clearBtn.style.display = 'block';
            } else {
                clearBtn.style.display = 'none';
            }
        };

        // Event Listeners
        input.addEventListener('input', toggleBtn);
        input.addEventListener('focus', toggleBtn); // Show on focus if value exists

        // Hide when not focused, but delay slightly to allow click on button
        // Actually, better to keep it visible if it has value, or just stick to standard UX?
        // User asked for "instant", implying always available when needed. 
        // Let's keep it simple: Show if value exists, regardless of focus.
        // Initial check
        toggleBtn();

        clearBtn.addEventListener('click', (e) => {
            e.preventDefault(); // Prevent focus loss if possible
            input.value = '';
            toggleBtn();
            input.focus();

            // Trigger input event manually so any bound listeners (like Search or validation) react
            const event = new Event('input', { bubbles: true });
            input.dispatchEvent(event);
        });
    });
}

// --- IndexedDB & Persistence ---
const DB_NAME = 'MRRManagerDB';
const DB_VERSION = 1;
let db;

async function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('handles')) {
                db.createObjectStore('handles');
            }
        };
        request.onsuccess = (e) => {
            db = e.target.result;
            resolve();
        };
        request.onerror = (e) => reject(e);
    });
}

async function storeFileHandle(handle, key = 'defaultHandle') {
    if (!db) return;
    const tx = db.transaction('handles', 'readwrite');
    const store = tx.objectStore('handles');
    store.put(handle, key);
}

async function getStoredFileHandle(key = 'defaultHandle') {
    if (!db) return null;
    return new Promise((resolve) => {
        const tx = db.transaction('handles', 'readonly');
        const store = tx.objectStore('handles');
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    });
}

/**
 * Verifies and requests permissions for a file handle.
 * @param {FileSystemHandle} handle 
 * @param {boolean} readOnly 
 * @returns {Promise<boolean>}
 */
async function verifyPermission(handle, readOnly = false) {
    if (!handle) return false;
    const opts = { mode: readOnly ? 'read' : 'readwrite' };

    // Check if permission is already granted
    if ((await handle.queryPermission(opts)) === 'granted') {
        return true;
    }

    // Request permission (Requires user gesture)
    try {
        if ((await handle.requestPermission(opts)) === 'granted') {
            return true;
        }
    } catch (e) {
        console.warn('Permission request failed:', e);
    }
    return false;
}


// --- File System Operations ---

async function checkAutoConnect() {
    const handle = await getStoredFileHandle('defaultHandle');
    const backupHandle = await getStoredFileHandle('backupHandle');

    if (!handle) return; // Nothing stored, fresh start

    fileHandle = handle;
    if (backupHandle) backupFileHandle = backupHandle;

    // Check if permission is already granted (happens if the tab was NOT closed, just refreshed)
    const opts = { mode: 'readwrite' };
    const alreadyGranted = (await fileHandle.queryPermission(opts)) === 'granted';

    if (alreadyGranted) {
        // Great - load immediately without needing any user action
        await loadData();
        updateConnectionStatus(true);
        populateMonthFilter();
        updateDashboard();
        renderTable();
        populateDropdowns();

        if (backupFileHandle && (await backupFileHandle.queryPermission(opts)) === 'granted') {
            await checkAutoConnectBackup(backupFileHandle);
        }
    } else {
        // Permission was reset (tab closed and reopened). We MUST have a user gesture.
        // Show the "Restore Session" button - clicking it will trigger requestPermission.
        const restoreBtn = document.getElementById('restoreSessionBtn');
        if (restoreBtn) {
            restoreBtn.style.display = 'block';
            restoreBtn.onclick = () => restoreSession(handle, backupHandle);
        }
    }
}

async function restoreSession(dataHandle, backupHandle) {
    const restoreBtn = document.getElementById('restoreSessionBtn');
    if (restoreBtn) {
        restoreBtn.disabled = true;
        restoreBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Reconnecting...';
    }

    try {
        // This is called from a click event - so requestPermission works here
        const dataGranted = await verifyPermission(dataHandle);
        if (!dataGranted) {
            showNotification('Permission denied for database file.', 'error');
            if (restoreBtn) {
                restoreBtn.disabled = false;
                restoreBtn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Restore Previous Session';
            }
            return;
        }

        fileHandle = dataHandle;
        await storeFileHandle(fileHandle, 'defaultHandle');
        await loadData();
        updateConnectionStatus(true);
        populateMonthFilter();
        updateDashboard();
        renderTable();
        populateDropdowns();

        // Also restore backup file if available
        if (backupHandle) {
            const backupGranted = await verifyPermission(backupHandle);
            if (backupGranted) {
                backupFileHandle = backupHandle;
                await storeFileHandle(backupFileHandle, 'backupHandle');
                await checkAutoConnectBackup(backupFileHandle);
                showNotification('✓ Session restored — Database & Backup connected!', 'success');
            } else {
                showNotification('✓ Database restored. Re-connect your backup file manually.', 'info');
            }
        } else {
            showNotification('✓ Database session restored!', 'success');
        }

        // Hide the restore button
        if (restoreBtn) restoreBtn.style.display = 'none';

    } catch (e) {
        console.error('Restore session failed:', e);
        showNotification('Restore failed. Please use Connect Project Folder instead.', 'error');
        if (restoreBtn) {
            restoreBtn.disabled = false;
            restoreBtn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Restore Previous Session';
        }
    }
}


async function connectDatabase() {
    try {
        if (fileHandle) {
            // Verify permission content
            const options = { mode: 'readwrite' };
            // If we are in "Sync" mode, this click triggers the permission prompt
            if ((await fileHandle.queryPermission(options)) === 'granted' ||
                (await fileHandle.requestPermission(options)) === 'granted') {

                await loadData();
                updateConnectionStatus(true); // Fully connected
                showNotification('Database synced successfully!', 'success');
                populateMonthFilter();
                updateDashboard();
                renderTable();
                populateDropdowns();

                // Store again just to be sure
                await storeFileHandle(fileHandle);

                // If backup handle exists but needs permission
                if (backupFileHandle) {
                    await backupFileHandle.requestPermission(options);
                    await checkAutoConnectBackup();
                }

                return;
            }
        }

        // If no handle or permission denied, open picker
        if (!window.showOpenFilePicker) {
            console.warn('File System Access API not available. Using fallback file picker.');
            if (dom.jsonFileInput) {
                dom.jsonFileInput.click();
            } else {
                showNotification('Connection system error. Please refresh.', 'error');
            }
            return;
        }

        const pickerOptions = {
            types: [
                {
                    description: 'JSON Files',
                    accept: {
                        'application/json': ['.json']
                    }
                }
            ],
            excludeAcceptAllOption: true,
            multiple: true // Enabled multiple selection
        };

        // Open file picker
        const handles = await window.showOpenFilePicker(pickerOptions);

        for (const handle of handles) {
            // Check for readwrite permission immediately
            const opts = { mode: 'readwrite' };
            if ((await handle.queryPermission(opts)) !== 'granted') {
                await handle.requestPermission(opts);
            }

            const lowerName = handle.name.toLowerCase();
            const isBackup = lowerName.includes('backup');

            if (isBackup) {
                backupFileHandle = handle;
                await storeFileHandle(handle, 'backupHandle');
                console.log('Backup file identified and stored:', handle.name);
            } else {
                fileHandle = handle;
                await storeFileHandle(handle, 'defaultHandle');
                console.log('Main database identified and stored:', handle.name);
            }
        }

        // Must have at least a main database to proceed
        if (!fileHandle) {
            showNotification('Please select at least your main data.json file.', 'warning');
            return;
        }

        // Read main file
        await loadData();

        // Update UI status
        updateConnectionStatus(true);

        if (backupFileHandle) {
            await checkAutoConnectBackup();
            showNotification('Both Database and Backup connected!', 'success');
        } else {
            showNotification('Database connected successfully!', 'success');
        }

        // Populate Month Filter
        populateMonthFilter();

        // Render View
        updateDashboard();
        renderTable();

    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error('Error connecting database:', err);
            showNotification('Failed to connect database.', 'error');
        }
    }
}

async function connectFolder() {
    try {
        if (!window.showDirectoryPicker) {
            showNotification('Your browser does not support folder connection. Use "Connect Database File" instead.', 'error');
            return;
        }

        // Request readwrite mode upfront
        const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
        let foundData = false;
        let foundBackup = false;

        // Iterate through folder entries
        for await (const [name, handle] of dirHandle.entries()) {
            if (handle.kind !== 'file') continue;

            const lowerName = name.toLowerCase();
            if (lowerName === 'data.json') {
                fileHandle = handle;
                await storeFileHandle(fileHandle, 'defaultHandle');
                foundData = true;
            } else if (lowerName === 'backup_data.json' || lowerName.includes('backup_data')) {
                backupFileHandle = handle;
                await storeFileHandle(backupFileHandle, 'backupHandle');
                foundBackup = true;
            }
        }

        if (foundData) {
            await loadData();
            updateConnectionStatus(true);
            populateMonthFilter();
            updateDashboard();
            renderTable();

            if (foundBackup) {
                // Initialize backup UI immediately from the handle we just found
                await checkAutoConnectBackup(backupFileHandle);
                showNotification('Folder connected: Both Database and Backup identified!', 'success');
            } else {
                updateBackupUI(false, 'Backup file not found in folder');
                showNotification('Folder connected: Database identified. No "backup_data.json" found.', 'info');
            }
        } else {
            showNotification('No "data.json" found in selected folder.', 'warning');
        }

    } catch (err) {
        if (err.name !== 'AbortError') {
            console.error('Error connecting folder:', err);
            showNotification('Failed to connect folder.', 'error');
        }
    }
}

async function handleSwitchDatabase() {
    if (!confirm("Are you sure you want to switch databases? You will be logged out to ensure session security with the new data.")) return;

    // Clear in-memory state
    fileHandle = null;

    // Clear persistence
    if (db) {
        const tx = db.transaction('handles', 'readwrite');
        const store = tx.objectStore('handles');
        store.delete('defaultHandle');
    }

    // Logout the user as different databases have different user lists
    handleLogout();

    // Trigger connection flow
    connectDatabase();
}

async function loadData() {
    if (!fileHandle) return;
    const file = await fileHandle.getFile();
    const text = await file.text();
    try {
        const parsed = JSON.parse(text);
        // Basic validation of structure
        if (!parsed.mrrs || !Array.isArray(parsed.mrrs)) {
            // Initialize if empty/invalid but valid JSON
            mrrData = {
                mrrs: [],
                settings: { lastMrrNo: 0 },
                masterData: { buyers: [], suppliers: [], receivers: [], items: [] },
                users: []
            };
        } else {
            mrrData = parsed;
            // Normalize all dates to ISO YYYY-MM-DD
            if (mrrData.mrrs && Array.isArray(mrrData.mrrs)) {
                mrrData.mrrs.forEach(m => {
                    if (m.date) m.date = formatDateISO(m.date);
                });
            }
            // Ensure settings exist
            if (!mrrData.settings) {
                mrrData.settings = {
                    lastMrrNo: 0,
                    backupSettings: { enabled: true, times: ['08:00', '13:00'], lastBackup: null }
                };
            } else if (!mrrData.settings.backupSettings) {
                mrrData.settings.backupSettings = { enabled: true, times: ['08:00', '13:00'], lastBackup: null };
            }
            // Ensure masterData exists
            if (!mrrData.masterData) {
                mrrData.masterData = { buyers: [], suppliers: [], receivers: [], items: [] };
                // Auto-populate from existing MRRs if masterData was missing
                mrrData.mrrs.forEach(m => {
                    updateMasterData(m, false);
                });
            }
            // Ensure users exists
            if (!mrrData.users) mrrData.users = [];
        }

        await initializeAdmin(); // Ensure at least one admin exists
        updateAppBranding(); // Update UI with saved app name
        populateDropdowns();

        // Also try to connect backup if it was saved in indexedDB
        await checkAutoConnectBackup();
    } catch (e) {
        console.error('Error loading data:', e);
        // If file is empty or invalid JSON, initialize fresh
        mrrData = {
            mrrs: [],
            settings: { lastMrrNo: 0 },
            masterData: { buyers: [], suppliers: [], receivers: [], items: [] },
            users: []
        };
        await initializeAdmin();
    }
}

async function handleFallbackJSONImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const text = await file.text();
        const parsed = JSON.parse(text);

        // Validation similar to loadData
        if (!parsed.mrrs || !Array.isArray(parsed.mrrs)) {
            showNotification('Invalid data file format.', 'error');
            return;
        }

        mrrData = parsed;
        // Normalize
        if (mrrData.mrrs) {
            mrrData.mrrs.forEach(m => { if (m.date) m.date = formatDateISO(m.date); });
        }
        if (!mrrData.settings) {
            mrrData.settings = {
                lastMrrNo: 0,
                backupSettings: { enabled: true, times: ['08:00', '13:00'], lastBackup: null }
            };
        } else if (!mrrData.settings.backupSettings) {
            mrrData.settings.backupSettings = { enabled: true, times: ['08:00', '13:00'], lastBackup: null };
        }
        if (!mrrData.masterData) {
            mrrData.masterData = { buyers: [], suppliers: [], receivers: [], items: [] };
            mrrData.mrrs.forEach(m => updateMasterData(m, false));
        }
        if (!mrrData.users) mrrData.users = [];

        await initializeAdmin();
        updateAppBranding();
        populateDropdowns();

        // Try to connect backup
        await checkAutoConnectBackup();

        // Update UI
        updateConnectionStatus(true);
        if (dom.dbNameDisplay) dom.dbNameDisplay.textContent = file.name + ' (Read-Only Mode)';

        showNotification('Database connected (Read-Only Fallback)! Note: Auto-save is disabled in this mode.', 'warning');

        // Refresh views
        populateMonthFilter();
        updateDashboard();
        renderTable();

    } catch (err) {
        console.error('Fallback import error:', err);
        showNotification('Failed to read database file.', 'error');
    }

    // Reset input
    event.target.value = '';
}

async function saveData() {
    if (!fileHandle) {
        // Fallback: If no fileHandle, they are in read-only/download mode
        showNotification('Auto-save is not available in this mode. Use Export CSV to save changes.', 'warning');
        return;
    }
    try {
        // Verify write permission
        const permission = await verifyPermission(fileHandle);
        if (!permission) {
            updateConnectionStatus(true, true); // Visual "Sync Required"
            showNotification('Permission lost. Please click the "Connected" badge to re-sync your data.', 'error');
            throw new Error('Permission denied');
        }

        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(mrrData, null, 2));
        await writable.close();
        updateDashboard();
        renderTable();
        populateMonthFilter(); // Refresh months in case new dates added
        populateDropdowns(); // Refresh dropdowns
    } catch (err) {
        console.error('Error saving data:', err);
        if (err.message !== 'Permission denied') {
            showNotification('Failed to save data. Please check your storage.', 'error');
        }
        throw err; // Re-throw so callers (like performBackup) know it failed
    }
}

function updateConnectionStatus(isConnected, needsSync = false) {
    if (isConnected) {
        if (needsSync) {
            // Sync Needed State
            dom.connectionStatus.classList.remove('disconnected');
            dom.connectionStatus.classList.remove('connected');
            dom.connectionStatus.classList.add('pending');

            dom.connectionStatus.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> <span>Action Needed</span>';

            dom.connectBtn.style.display = 'inline-flex';
            dom.connectBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Sync Data';
            dom.connectBtn.classList.add('reconnect-mode');
        } else {
            // Fully Connected State
            dom.connectionStatus.classList.remove('disconnected');
            dom.connectionStatus.classList.remove('pending');
            dom.connectionStatus.classList.add('connected');
            dom.connectionStatus.innerHTML = '<i class="fa-solid fa-link"></i> <span>Connected</span>';

            dom.connectBtn.style.display = 'none';
            dom.connectBtn.classList.remove('reconnect-mode');

            // Update filename display
            if (dom.dbNameDisplay && fileHandle) {
                dom.dbNameDisplay.textContent = fileHandle.name;
            }
        }
    } else {
        // Disconnected State
        dom.connectionStatus.classList.add('disconnected');
        dom.connectionStatus.classList.remove('connected');
        dom.connectionStatus.classList.remove('pending');
        dom.connectionStatus.innerHTML = '<i class="fa-solid fa-database"></i> <span>Disconnected</span>';

        if (dom.dbNameDisplay) {
            dom.dbNameDisplay.textContent = 'No database selected';
        }

        dom.connectBtn.style.display = 'inline-flex';
        dom.connectBtn.innerHTML = '<i class="fa-solid fa-plug"></i> Connect Database';
        dom.connectBtn.classList.remove('reconnect-mode');
    }
}

// --- CRUD Operations ---

function openModal(editId = null) {
    if (editId && (!currentUser || currentUser.role !== 'admin')) {
        showNotification('Unauthorized: Only admins can edit MRRs.', 'error');
        return;
    }
    if (!fileHandle) {
        showNotification('Please connect database first.', 'error');
        return;
    }

    const form = dom.mrrForm;
    form.reset();

    if (editId) {
        const mrr = mrrData.mrrs.find(m => m.id === editId);
        if (mrr) {
            document.getElementById('editId').value = mrr.id;
            document.getElementById('date').value = mrr.date;
            document.getElementById('mrrNo').value = mrr.mrrNo;
            document.getElementById('challanNo').value = mrr.challanNo;
            document.getElementById('itemName').value = mrr.itemName;
            document.getElementById('quantity').value = mrr.quantity;
            document.getElementById('unit').value = mrr.unit;
            document.getElementById('buyerName').value = mrr.buyerName || '';
            document.getElementById('orderNo').value = mrr.orderNo || '';
            document.getElementById('supplierName').value = mrr.supplierName || '';
            document.getElementById('receiver').value = mrr.receiver || '';
            document.getElementById('rackLocation').value = mrr.rackLocation || '';
            document.getElementById('remarks').value = mrr.remarks || '';

            dom.modalTitle.textContent = 'Edit MRR';
        }
    } else {
        document.getElementById('editId').value = '';
        // Auto-generate MRR No for display (actual assignment on save)
        const nextNo = (mrrData.settings.lastMrrNo || 0) + 1;
        document.getElementById('mrrNo').value = `MRR-${String(nextNo).padStart(3, '0')}`;
        // Default Date: Today
        document.getElementById('date').valueAsDate = new Date();
        dom.modalTitle.textContent = 'Add New MRR';
    }

    // Trigger clear buttons update for all inputs
    // This is needed because setting .value programmatically doesn't trigger 'input' event
    document.querySelectorAll('.input-wrapper input, .input-wrapper textarea').forEach(input => {
        const event = new Event('input');
        input.dispatchEvent(event);
    });

    dom.modal.classList.add('active');
}

function closeModal() {
    dom.modal.classList.remove('active');
}

async function handleFormSubmit(e, keepOpen = null) {
    if (e) e.preventDefault(); // Double ensure logic

    // Safety check for file handle
    if (!fileHandle) {
        showNotification('Database not connected!', 'error');
        return;
    }

    const formData = new FormData(dom.mrrForm); // Use dom.mrrForm directly
    const editId = document.getElementById('editId').value;

    // Construct Object
    const entry = {
        id: editId || generateId(),
        date: document.getElementById('date').value,
        challanNo: document.getElementById('challanNo').value.trim(),
        itemName: document.getElementById('itemName').value.trim(),
        quantity: parseFloat(document.getElementById('quantity').value),
        unit: document.getElementById('unit').value,
        buyerName: document.getElementById('buyerName').value.trim(),
        orderNo: document.getElementById('orderNo').value.trim(),
        supplierName: document.getElementById('supplierName').value.trim(),
        receiver: document.getElementById('receiver').value.trim(),
        rackLocation: document.getElementById('rackLocation').value.trim(),
        remarks: document.getElementById('remarks').value.trim()
    };

    // Update Master Data
    updateMasterData(entry, true);

    if (editId) {
        // Update existing
        const index = mrrData.mrrs.findIndex(m => m.id === editId);
        if (index !== -1) {
            // Keep original MRR No
            entry.mrrNo = mrrData.mrrs[index].mrrNo;
            mrrData.mrrs[index] = entry;
        }
    } else {
        // Create new
        const nextNo = (mrrData.settings.lastMrrNo || 0) + 1;
        entry.mrrNo = `MRR-${String(nextNo).padStart(3, '0')}`;
        mrrData.mrrs.push(entry);
        mrrData.settings.lastMrrNo = nextNo;
    }

    await saveData();

    // Default Behavior:
    // If keepOpen argument is null (not specified by button):
    // - New Entry: Keep Open (True) -> Logic from user "SAVE ONE AFTER ONE"
    // - Edit Entry: Close (False) -> Standard expectation
    if (keepOpen === null) {
        keepOpen = !editId;
    }

    if (keepOpen) {
        // Consolidated notification
        showNotification(editId ? 'MRR saved! Ready for next.' : 'MRR created! Ready for next.', 'success');

        // Reset specific fields but keep Date/Challan/Buyer maybe? 
        // User said "MULTYPAL ONE AFTER ONE", usually means same challan distinct items.
        // Let's clear: Item Name, Qty, Remarks. Keep others?
        // For now, let's keep it simple and reset item fields but keep Date/Challan/Buyer/Supplier/Receiver/Order?
        // Use case: Adding multiple items for same challan.

        document.getElementById('challanNo').value = '';
        // document.getElementById('itemName').value = '';
        document.getElementById('quantity').value = '';
        document.getElementById('orderNo').value = '';
        document.getElementById('remarks').value = '';
        document.getElementById('editId').value = '';

        // Generate NEW MRR No
        const nextNo = (mrrData.settings.lastMrrNo || 0) + 1;
        document.getElementById('mrrNo').value = `MRR-${String(nextNo).padStart(3, '0')}`;

        // Refocus Item Name
        document.getElementById('challanNo').focus();

    } else {
        showNotification(editId ? 'MRR updated successfully!' : 'MRR created successfully!', 'success');
        closeModal();
    }
}

async function deleteMrr(id) {
    if (!confirm('Are you sure you want to delete this MRR?')) return;

    mrrData.mrrs = mrrData.mrrs.filter(m => m.id !== id);
    await saveData();
    showNotification('MRR deleted.', 'success');
}

// --- UI Rendering ---

function updateDashboard() {
    const mrrs = mrrData.mrrs;

    // Total MRRs
    dom.totalMrrs.textContent = mrrs.length;

    // Unique Items (approx by name)
    const uniqueItems = new Set(mrrs.map(m => m.itemName.toLowerCase().trim()));
    dom.totalItems.textContent = uniqueItems.size;

    // This Month Count
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-11

    const thisMonth = mrrs.filter(m => {
        if (!m.date) return false;
        const d = new Date(m.date);
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });
    dom.monthCount.textContent = thisMonth.length;

    // Render new graphical stats
    renderGraphicalStats();
}

function renderGraphicalStats() {
    const mrrs = mrrData.mrrs;
    if (!mrrs || mrrs.length === 0) {
        document.querySelectorAll('.ranking-list').forEach(list => {
            list.innerHTML = '<div class="ranking-item placeholder">No data available</div>';
        });
        return;
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthlyMrrs = mrrs.filter(m => {
        if (!m.date) return false;
        const d = new Date(m.date);
        return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
    });

    // Helper for summing quantity
    const sumQty = (data, key) => {
        const result = {};
        data.forEach(m => {
            const name = m[key] || 'Unknown';
            const qty = parseFloat(m.quantity) || 0;
            result[name] = (result[name] || 0) + qty;
        });
        return Object.entries(result).sort((a, b) => b[1] - a[1]).slice(0, 10);
    };

    // 1. Top Buyers (Total)
    renderRankingList('topBuyersList', sumQty(mrrs, 'buyerName'));

    // 2. Top Items (Total)
    renderRankingList('topItemsList', sumQty(mrrs, 'itemName'));

    // 3. Top Buyers (This Month)
    renderRankingList('topBuyersMonthList', sumQty(monthlyMrrs, 'buyerName'));

    // 6. Top Suppliers (Total)
    renderRankingList('topSuppliersList', sumQty(mrrs, 'supplierName'));

    // 7. Monthly Growth
    renderGrowthStats(mrrs);

    // 8. Recent Activity
    renderRecentActivity(mrrs);
}

function renderGrowthStats(mrrs) {
    const container = document.getElementById('growthStatsList');
    container.innerHTML = '';

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const lastMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const lastYear = lastMonthDate.getFullYear();
    const lastMonth = lastMonthDate.getMonth();

    const currentTotal = mrrs
        .filter(m => {
            if (!m.date) return false;
            const d = new Date(m.date);
            return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
        })
        .reduce((sum, m) => sum + (parseFloat(m.quantity) || 0), 0);

    const lastTotal = mrrs
        .filter(m => {
            if (!m.date) return false;
            const d = new Date(m.date);
            return d.getFullYear() === lastYear && d.getMonth() === lastMonth;
        })
        .reduce((sum, m) => sum + (parseFloat(m.quantity) || 0), 0);

    let growthPercent = 0;
    let growthClass = 'neutral';
    let growthIcon = 'fa-minus';

    if (lastTotal > 0) {
        growthPercent = ((currentTotal - lastTotal) / lastTotal) * 100;
        growthClass = growthPercent >= 0 ? 'positive' : 'negative';
        growthIcon = growthPercent >= 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down';
    } else if (currentTotal > 0) {
        growthPercent = 100;
        growthClass = 'positive';
        growthIcon = 'fa-arrow-trend-up';
    }

    const item = document.createElement('div');
    item.className = 'growth-card-content';
    item.innerHTML = `
        <div class="growth-main">
            <div class="growth-percent ${growthClass}">
                <i class="fa-solid ${growthIcon}"></i>
                <span>${growthPercent >= 0 ? '+' : ''}${growthPercent.toFixed(1)}%</span>
            </div>
            <div class="growth-label">vs Last Month</div>
        </div>
        <div class="growth-details">
            <div class="growth-detail-item">
                <span class="label">This Month</span>
                <span class="value">${new Intl.NumberFormat().format(currentTotal.toFixed(0))}</span>
            </div>
            <div class="growth-detail-item">
                <span class="label">Last Month</span>
                <span class="value">${new Intl.NumberFormat().format(lastTotal.toFixed(0))}</span>
            </div>
        </div>
    `;
    container.appendChild(item);
}

function renderRecentActivity(mrrs) {
    const container = document.getElementById('recentActivityList');
    container.innerHTML = '';

    const recent = [...mrrs]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 10);

    if (recent.length === 0) {
        container.innerHTML = '<div class="ranking-item placeholder">No activity found</div>';
        return;
    }

    recent.forEach(m => {
        const item = document.createElement('div');
        item.className = 'activity-item';
        item.innerHTML = `
            <div class="activity-icon"><i class="fa-solid fa-circle-plus"></i></div>
            <div class="activity-details">
                <div class="activity-header">
                    <span class="activity-buyer">${m.buyerName || 'Unknown'}</span>
                    <span class="activity-date">${m.date}</span>
                </div>
                <div class="activity-info">${m.itemName} - ${new Intl.NumberFormat().format(m.quantity)} Qty</div>
            </div>
        `;
        container.appendChild(item);
    });
}

function renderRankingList(elementId, data) {
    const container = document.getElementById(elementId);
    container.innerHTML = '';

    if (data.length === 0) {
        container.innerHTML = '<div class="ranking-item placeholder">No data available</div>';
        return;
    }

    const maxQty = data[0][1];

    data.forEach(([name, qty]) => {
        const percentage = maxQty > 0 ? (qty / maxQty) * 100 : 0;
        const formattedQty = new Intl.NumberFormat().format(qty.toFixed(0)); // Format as 1,234

        const item = document.createElement('div');
        item.className = 'ranking-item';
        item.innerHTML = `
            <div class="ranking-info">
                <span class="ranking-name">${name}</span>
                <span class="ranking-count">${formattedQty} Qty</span>
            </div>
            <div class="progress-bar-bg">
                <div class="progress-bar-fill" style="width: 0%"></div>
            </div>
        `;
        container.appendChild(item);

        // Trigger animation after a short delay
        setTimeout(() => {
            const fill = item.querySelector('.progress-bar-fill');
            if (fill) fill.style.width = percentage + '%';
        }, 50);
    });
}

function populateMonthFilter() {
    const mrrs = mrrData.mrrs;
    const yearMonthData = {}; // { "2026": ["2026-02", "2026-01"], "2025": [...] }

    mrrs.forEach(m => {
        if (m.date) {
            const d = new Date(m.date);
            if (!isNaN(d.getTime())) {
                const year = d.getFullYear().toString();
                const month = String(d.getMonth() + 1).padStart(2, '0');
                const yearMonth = `${year}-${month}`;

                if (!yearMonthData[year]) yearMonthData[year] = new Set();
                yearMonthData[year].add(yearMonth);
            }
        }
    });

    const years = Object.keys(yearMonthData).sort().reverse();
    const currentVal = dom.monthFilter.value;

    // Clear and build the custom menu
    dom.monthFilterMenu.innerHTML = '';

    // Add "All Months"
    const allItem = document.createElement('div');
    allItem.className = `dropdown-item all-months-item ${currentVal === 'all' ? 'selected' : ''}`;
    allItem.innerHTML = `<i class="fa-solid fa-calendar-days"></i> All Months`;
    allItem.onclick = () => selectMonthFilter('all', 'All Months');
    dom.monthFilterMenu.appendChild(allItem);

    years.forEach(year => {
        const yearHeader = document.createElement('div');
        yearHeader.className = 'dropdown-year-header';
        yearHeader.innerHTML = `
            <span>${year}</span>
            <i class="fa-solid fa-chevron-right"></i>
        `;

        const monthsContainer = document.createElement('div');
        monthsContainer.className = 'dropdown-months-container';

        const sortedMonths = Array.from(yearMonthData[year]).sort().reverse();
        sortedMonths.forEach(ym => {
            const date = new Date(ym + '-01');
            const monthName = date.toLocaleDateString('default', { month: 'long' });
            const label = `${monthName} ${year}`;

            const monthItem = document.createElement('div');
            monthItem.className = `dropdown-month-item ${currentVal === ym ? 'selected' : ''}`;
            monthItem.textContent = monthName;
            monthItem.onclick = (e) => {
                e.stopPropagation();
                selectMonthFilter(ym, label);
            };
            monthsContainer.appendChild(monthItem);
        });

        yearHeader.onclick = (e) => {
            e.stopPropagation();
            const isOpen = yearHeader.classList.contains('expanded');

            // Close others (optional accordion behavior)
            dom.monthFilterMenu.querySelectorAll('.dropdown-year-header').forEach(h => {
                h.classList.remove('expanded');
                h.nextElementSibling.style.maxHeight = null;
            });

            if (!isOpen) {
                yearHeader.classList.add('expanded');
                monthsContainer.style.maxHeight = monthsContainer.scrollHeight + "px";
            }
        };

        dom.monthFilterMenu.appendChild(yearHeader);
        dom.monthFilterMenu.appendChild(monthsContainer);
    });

    // Sync trigger text
    if (currentVal === 'all') {
        dom.monthFilterTrigger.querySelector('span').textContent = 'All Months';
    } else {
        const date = new Date(currentVal + '-01');
        if (!isNaN(date.getTime())) {
            dom.monthFilterTrigger.querySelector('span').textContent = date.toLocaleDateString('default', { month: 'long', year: 'numeric' });
        }
    }
}

function selectMonthFilter(value, label) {
    // Ensure the hidden select has this option so it can hold the value
    let option = Array.from(dom.monthFilter.options).find(o => o.value === value);
    if (!option) {
        option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        dom.monthFilter.appendChild(option);
    }

    dom.monthFilter.value = value;
    dom.monthFilterTrigger.querySelector('span').textContent = label;
    dom.monthFilterMenu.classList.remove('active');
    dom.monthFilterTrigger.classList.remove('active');

    // Trigger existing filter logic
    pagination.page = 1;
    renderTable();
}

// Global click handler to close menu
document.addEventListener('click', (e) => {
    if (dom.monthFilterTrigger && !dom.monthFilterTrigger.contains(e.target) && !dom.monthFilterMenu.contains(e.target)) {
        dom.monthFilterMenu.classList.remove('active');
        dom.monthFilterTrigger.classList.remove('active');
    }
});

function handleSort(column) {
    if (currentSort.column === column) {
        // Toggle order
        currentSort.order = currentSort.order === 'asc' ? 'desc' : 'asc';
    } else {
        // New column, default to asc unless date/qty -> desc (optional, but standard is asc)
        currentSort.column = column;
        currentSort.order = 'asc';
    }
    renderTable();
}

function getFilteredData() {
    const searchText = dom.searchInput.value.toLowerCase().trim();
    const monthVal = dom.monthFilter.value;

    return mrrData.mrrs.filter(m => {
        // Month Filter
        if (monthVal !== 'all') {
            if (!m.date) return false;
            const d = new Date(m.date);
            const entryMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            if (entryMonth !== monthVal) return false;
        }

        // Search Filter
        if (searchText === '') return true;

        const searchStr = `${m.mrrNo} ${m.challanNo} ${m.itemName} ${m.buyerName} ${m.orderNo} ${m.supplierName}`.toLowerCase();
        return searchStr.includes(searchText);
    });
}

function renderTable() {
    let filtered = getFilteredData();

    // Sorting Logic
    const { column, order } = currentSort;
    filtered.sort((a, b) => {
        let valA = a[column];
        let valB = b[column];

        // Handle null/undef
        if (valA == null) valA = '';
        if (valB == null) valB = '';

        // Specific type handling
        if (column === 'quantity') {
            valA = parseFloat(valA) || 0;
            valB = parseFloat(valB) || 0;
        } else if (column === 'date') {
            valA = new Date(valA);
            valB = new Date(valB);
        } else {
            // Natural/Numeric sorting for strings (covers MRR-1004 etc.)
            return order === 'asc'
                ? valA.toString().localeCompare(valB.toString(), undefined, { numeric: true, sensitivity: 'base' })
                : valB.toString().localeCompare(valA.toString(), undefined, { numeric: true, sensitivity: 'base' });
        }

        if (valA < valB) return order === 'asc' ? -1 : 1;
        if (valA > valB) return order === 'asc' ? 1 : -1;
        return 0;
    });

    // Update Sort Icons
    document.querySelectorAll('th[data-sort] i').forEach(icon => {
        icon.className = 'fa-solid fa-sort'; // Reset to neutral
        icon.style.opacity = '0.3';
    });
    const activeHeader = document.querySelector(`th[data-sort="${column}"]`);
    if (activeHeader) {
        const icon = activeHeader.querySelector('i');
        icon.className = order === 'asc' ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
        icon.style.opacity = '1';
    }

    // Pagination Logic
    const totalItems = filtered.length;
    let totalPages = 1;
    let startIndex = 0;
    let endIndex = totalItems;
    let pagedData = filtered;

    if (pagination.limit !== Infinity) {
        totalPages = Math.ceil(totalItems / pagination.limit);
        // Correct page if out of bounds (e.g. after search)
        if (pagination.page > totalPages) pagination.page = totalPages || 1;
        if (pagination.page < 1) pagination.page = 1;

        startIndex = (pagination.page - 1) * pagination.limit;
        endIndex = Math.min(startIndex + pagination.limit, totalItems);
        pagedData = filtered.slice(startIndex, endIndex);
    }

    // Render Table Body
    dom.mrrTableBody.innerHTML = '';

    if (totalItems === 0) {
        const row = document.createElement('tr');
        row.className = 'empty-state-row';
        row.innerHTML = `
            <td colspan="12">
                <div class="empty-state">
                    <i class="fa-solid fa-folder-open"></i>
                    <p>No records found matching your criteria.</p>
                </div>
            </td>
        `;
        dom.mrrTableBody.appendChild(row);

        // Update Pagination Info Empty
        dom.paginationInfo.textContent = `Showing 0 to 0 of 0 entries`;
        dom.prevPageBtn.disabled = true;
        dom.nextPageBtn.disabled = true;
        dom.pageNumbers.textContent = '';
        return;
    }

    pagedData.forEach(m => {
        const row = document.createElement('tr');
        const isAdmin = currentUser && currentUser.role === 'admin';
        row.innerHTML = `
            <td>${m.date}</td>
            <td><span style="font-weight: 600; color: var(--accent-color);">${m.mrrNo}</span></td>
            <td>${m.challanNo}</td>
            <td style="font-weight: 500;">${m.itemName}</td>
            <td>${m.buyerName || '-'}</td>
            <td>${m.orderNo || '-'}</td>
            <td><span class="badge">${m.unit}</span></td>
            <td style="font-weight: 600;">${m.quantity}</td>
            <td>${m.supplierName || '-'}</td>
            <td>${m.receiver || '-'}</td>
            <td>${m.rackLocation || '-'}</td>
            <td>
                ${isAdmin ? `
                <div class="action-buttons">
                    <button type="button" class="icon-btn edit" onclick="window.openModal('${m.id}')" title="Edit">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button type="button" class="icon-btn delete" onclick="window.deleteMrr(event, '${m.id}')" title="Delete">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
                ` : '<span style="color: var(--text-secondary); font-size: 12px;">View Only</span>'}
            </td>
        `;
        dom.mrrTableBody.appendChild(row);
    });

    // Update Pagination Controls
    dom.paginationInfo.textContent = `Showing ${startIndex + 1} to ${endIndex} of ${totalItems} entries`;

    dom.prevPageBtn.disabled = pagination.page <= 1;
    dom.nextPageBtn.disabled = pagination.page >= totalPages;

    // Page Numbers (Simple: "Page X of Y")
    dom.pageNumbers.textContent = `Page ${pagination.page} of ${totalPages}`;
}

// Expose functions to global scope for HTML onclick
window.openModal = openModal;
window.exportMonthlySummary = exportMonthlySummary;
// Update deleteMrr to accept event
window.deleteMrr = async function (event, id) {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Unauthorized: Only admins can delete MRRs.', 'error');
        return;
    }
    if (event) event.preventDefault();
    if (event && event.stopPropagation) event.stopPropagation();

    if (!fileHandle) {
        // Try to recover handle if we are in "Optimistic Connected" state
        const handle = await getStoredFileHandle();
        if (handle) fileHandle = handle;
        else {
            showNotification('Please connect database first.', 'error');
            return;
        }
    }

    if (!confirm('Are you sure you want to delete this MRR?')) return;

    // Optimistic UI update
    const originalMrrs = [...mrrData.mrrs];
    mrrData.mrrs = mrrData.mrrs.filter(m => m.id !== id);

    try {
        await saveData();
        showNotification('MRR deleted.', 'success');
    } catch (e) {
        // Rollback on error
        mrrData.mrrs = originalMrrs;
        showNotification('Failed to delete. Check connection.', 'error');
        console.error(e);
    }
};

// --- CSV Import/Export ---

function exportToCSV() {
    const filtered = getFilteredData();

    if (!filtered.length) {
        showNotification('No data to export for current filter.', 'error');
        return;
    }

    // Flatten data for CSV
    const csvData = filtered.map(m => ({
        'DATE': m.date,
        'MRR NO': m.mrrNo,
        'CHALLAN NO': m.challanNo,
        'ITEM NAME': m.itemName,
        'BUYER NAME': m.buyerName,
        'ORDER NO': m.orderNo,
        'UNIT': m.unit,
        'QUANTITY': m.quantity,
        'SUPPLIER': m.supplierName,
        'RECEIVER': m.receiver,
        'RACK': m.rackLocation,
        'REMARKS': m.remarks
    }));

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    const selectedOption = dom.monthFilter.options[dom.monthFilter.selectedIndex];
    const fileName = dom.monthFilter.value === 'all'
        ? `MRR_Export_All_Months_${new Date().toISOString().slice(0, 10)}.csv`
        : `MRR OF ${selectedOption.textContent.toUpperCase()}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function exportMonthlySummary() {
    const filtered = getFilteredData();
    if (!filtered.length) {
        showNotification('No data to export for current filter.', 'error');
        return;
    }

    // Group by Buyer and Item
    const summary = {};
    filtered.forEach(m => {
        const buyer = m.buyerName || 'No Buyer';
        const item = m.itemName || 'Unnamed Item';
        const key = `${buyer}|${item}`;

        if (!summary[key]) {
            summary[key] = {
                'BUYER NAME': buyer,
                'ITEM NAME': item,
                'TOTAL QTY': 0,
                'MRR COUNT': 0,
                'UNIT': m.unit || 'PCS'
            };
        }
        summary[key]['TOTAL QTY'] += parseFloat(m.quantity) || 0;
        summary[key]['MRR COUNT'] += 1;
    });

    const summaryData = Object.values(summary).sort((a, b) => {
        const buyerCmp = a['BUYER NAME'].localeCompare(b['BUYER NAME']);
        if (buyerCmp !== 0) return buyerCmp;
        return a['ITEM NAME'].localeCompare(b['ITEM NAME']);
    });

    const csv = Papa.unparse(summaryData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    const selectedOption = dom.monthFilter.options[dom.monthFilter.selectedIndex];
    const fileName = `MRR_SUMMARY_${selectedOption.textContent.toUpperCase().replace(/\s+/g, '_')}.csv`;

    link.setAttribute('href', url);
    link.setAttribute('download', fileName);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function handleCSVImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: async function (results) {
            if (results.data && results.data.length > 0) {
                let importedCount = 0;
                let errorCount = 0;
                let errorDetails = [];
                let nextNo = mrrData.settings.lastMrrNo;

                const selectedFormat = dom.csvDateFormat.value;

                results.data.forEach((row, index) => {
                    const rowNum = index + 2; // 1-based + header

                    // Mapping with multiple possible header names
                    const date = row['DATE'] || row['Date'] || row['date'];
                    const challan = row['CHALLAN NO'] || row['CHALLAN_NO'] || row['Challan No'] || row['challan_no'];
                    const item = row['ITEM NAME'] || row['ITEM_NAME'] || row['Item Name'] || row['item_name'];
                    const qty = row['QUANTITY'] || row['Quantity'] || row['Qty'] || row['qty'];

                    // Validation
                    let vErrors = [];
                    if (!date) vErrors.push('Missing Date');
                    if (!challan) vErrors.push('Missing Challan No');
                    if (!item) vErrors.push('Missing Item Name');
                    if (!qty || isNaN(parseFloat(qty))) vErrors.push('Invalid Quantity');

                    if (vErrors.length === 0) {
                        // Check if MRR No exists in CSV
                        let mrrNo = row['MRR NO'] || row['MRR_NO'] || row['MRR No'] || row['mrr_no'];

                        if (mrrNo) {
                            const numericPart = parseInt(mrrNo.replace(/\D/g, ''));
                            if (!isNaN(numericPart) && numericPart > nextNo) {
                                nextNo = numericPart;
                            }
                        } else {
                            nextNo++;
                            mrrNo = `MRR-${String(nextNo).padStart(3, '0')}`;
                        }

                        const newEntry = {
                            id: generateId(),
                            date: formatDateISO(date, selectedFormat),
                            mrrNo: mrrNo,
                            challanNo: challan.toString().trim(),
                            itemName: item.toString().trim(),
                            quantity: parseFloat(qty),
                            unit: row['UNIT'] || row['Unit'] || row['unit'] || 'PCS',
                            buyerName: (row['BUYER NAME'] || row['BUYER_NAME'] || row['Buyer Name'] || '').toString().trim(),
                            orderNo: (row['ORDER NO'] || row['ORDER_NO'] || row['Order No'] || '').toString().trim(),
                            supplierName: (row['SUPPLIER'] || row['Supplier'] || row['supplier'] || '').toString().trim(),
                            receiver: (row['RECEIVER'] || row['Receiver'] || row['receiver'] || '').toString().trim(),
                            rackLocation: (row['RACK'] || row['Rack'] || row['rack'] || '').toString().trim(),
                            remarks: (row['REMARKS'] || row['Remarks'] || row['remarks'] || '').toString().trim()
                        };
                        mrrData.mrrs.push(newEntry);
                        importedCount++;
                    } else {
                        errorCount++;
                        if (errorDetails.length < 5) {
                            errorDetails.push(`Row ${rowNum}: ${vErrors.join(', ')}`);
                        }
                    }
                });

                mrrData.settings.lastMrrNo = nextNo;

                if (importedCount > 0) {
                    // Update master data from all new entries
                    mrrData.mrrs.forEach(m => updateMasterData(m, false));
                    await saveData();

                    if (errorCount > 0) {
                        let msg = `Successfully imported ${importedCount} records. ${errorCount} skipped due to errors.`;
                        if (errorDetails.length > 0) msg += ` First errors: ${errorDetails.join(' | ')}`;
                        showNotification(msg, 'warning');
                    } else {
                        showNotification(`Successfully imported all ${importedCount} records.`, 'success');
                    }
                } else {
                    let msg = 'Import failed: No valid records found.';
                    if (errorDetails.length > 0) msg += ` ${errorDetails[0]}`;
                    showNotification(msg, 'error');
                }
            }
            // Reset input
            dom.csvFileInput.value = '';
        },
        error: function (err) {
            console.error('CSV Parse Error:', err);
            showNotification('Error parsing CSV file.', 'error');
            dom.csvFileInput.value = '';
        }
    });
}

// --- Utils ---

function formatDateISO(dateStr, inputFormat = null) {
    if (!dateStr) return '';

    // If a specific format is provided, try to parse it manually first
    if (inputFormat === 'DD/MM/YYYY') {
        const parts = dateStr.split(/[\/\-.]/);
        if (parts.length === 3) {
            const day = parts[0].padStart(2, '0');
            const month = parts[1].padStart(2, '0');
            const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            return `${year}-${month}-${day}`;
        }
    } else if (inputFormat === 'MM/DD/YYYY') {
        const parts = dateStr.split(/[\/\-.]/);
        if (parts.length === 3) {
            const month = parts[0].padStart(2, '0');
            const day = parts[1].padStart(2, '0');
            const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            return `${year}-${month}-${day}`;
        }
    } else if (inputFormat === 'YYYY-MM-DD') {
        const parts = dateStr.split(/[\/\-.]/);
        if (parts.length === 3) {
            const year = parts[0];
            const month = parts[1].padStart(2, '0');
            const day = parts[2].padStart(2, '0');
            return `${year}-${month}-${day}`;
        }
    }

    // Fallback to standard JS Date parsing
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr; // Return as-is if invalid
    return d.toISOString().split('T')[0];
}

function showNotification(msg, type = 'success') {
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;

    const icon = type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle';

    notif.innerHTML = `
        <i class="fa-solid ${icon}"></i>
        <span>${msg}</span>
    `;

    dom.notificationContainer.appendChild(notif);

    // Auto remove
    setTimeout(() => {
        if (notif.parentElement) {
            notif.classList.add('slide-out');
            setTimeout(() => notif.remove(), 400);
        }
    }, 4000);
}

function showTributeNotification() {
    const notif = document.createElement('div');
    notif.className = 'notification tribute';

    // Apply animation durations via CSS variables for better control
    notif.style.setProperty('--tribute-in-duration', `${TRIBUTE_IN_ANIM_MS}ms`);
    notif.style.setProperty('--tribute-out-duration', `${TRIBUTE_EXIT_ANIM_MS}ms`);

    notif.innerHTML = `
        <div style="display: flex; align-items: center; gap: 15px;">
            <div style="position: relative; flex-shrink: 0;">
                <img src="Developer.png" class="tribute-img" alt="Developer" onerror="this.onerror=null; this.outerHTML='<i class=\'fa-solid fa-crown tribute-icon\'></i>';">
            </div>
            <div>
                <strong style="display: block; font-size: 14px; margin-bottom: 2px;">App Creator Tribute</strong>
                <span style="font-size: 13px; color: var(--text-secondary);">Developed with ❤️ by <strong>M SABID</strong></span>
                <a href="https://wa.me/8801826311125" target="_blank" style="display: block; font-size: 12px; color: #25D366; text-decoration: none; margin-top: 4px;">
                    <i class="fa-brands fa-whatsapp"></i> +8801826311125
                </a>
            </div>
        </div>
        <button class="close-notif" title="Close">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;

    dom.notificationContainer.appendChild(notif);

    const handleRemoval = () => {
        if (notif.classList.contains('slide-out')) return;
        notif.classList.add('slide-out');
        setTimeout(() => {
            notif.remove();
            // Schedule next appearance after removal
            setTimeout(showTributeNotification, TRIBUTE_GAP_MS);
        }, TRIBUTE_EXIT_ANIM_MS);
    };

    const closeBtn = notif.querySelector('.close-notif');
    closeBtn.onclick = handleRemoval;
}

// Show instantly on load (initial call)
showTributeNotification();

// --- Authentication ---

function initAuth() {
    if (!dom.loginForm) return;

    dom.loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = dom.loginUser.value.trim();
        const password = dom.loginPass.value.trim();

        if (!username || !password) {
            showNotification('Please enter both username and password.', 'error');
            return;
        }

        // Force initialize admin if users array is empty (redundant check but safe)
        if (!mrrData.users || mrrData.users.length === 0) {
            await initializeAdmin();
        }

        const user = await validateLogin(username, password);
        if (user) {
            enterApp(user);
        } else {
            // Check if user is trying admin/admin and it's failing - maybe hash mismatch?
            if (username.toLowerCase() === 'admin' && password === 'admin') {
                showNotification('Login failed. Attempting to repair admin account...', 'warning');
                await initializeAdmin(); // Re-hash and try again once
                const retryUser = await validateLogin(username, password);
                if (retryUser) {
                    enterApp(retryUser);
                    return;
                }
            }
            showNotification('Invalid username or password', 'error');
            dom.loginPass.value = '';
        }
    });

    // Check if already authenticated in this session
    try {
        const savedUserJson = sessionStorage.getItem('mrr_auth_user');
        if (savedUserJson) {
            const savedUser = JSON.parse(savedUserJson);
            enterApp(savedUser);
        }
    } catch (e) {
        console.warn('Session storage access restricted:', e);
    }
}

async function validateLogin(username, password) {
    if (!mrrData.users || mrrData.users.length === 0) {
        return null;
    }

    const hashedPass = await hashPassword(password);
    const user = mrrData.users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === hashedPass);
    return user || null;
}

function enterApp(user) {
    currentUser = user;
    sessionStorage.setItem('mrr_auth_user', JSON.stringify(user));
    dom.loginOverlay.style.display = 'none';
    dom.appContainer.style.display = 'flex';

    // Update Profile Header
    if (dom.userProfileHeader) {
        dom.userProfileHeader.style.display = 'flex';
        if (dom.userNameDisplay) dom.userNameDisplay.textContent = user.username;
        if (dom.userAvatar) dom.userAvatar.textContent = user.username.charAt(0).toUpperCase();
    }

    updateAppBranding(); // Ensure correct branding on entry
    showNotification(`Welcome back, ${user.username}!`, 'success');
}

async function hashPassword(password) {
    if (!password) return '';

    // Fallback if Crypto API is restricted (e.g. non-secure context)
    if (!window.crypto || !window.crypto.subtle) {
        console.warn('Crypto API not available. Using basic fallback hash.');
        // Simple non-secure hash for functionality in restricted environments
        let hash = 0;
        for (let i = 0; i < password.length; i++) {
            const char = password.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return `fb_${hash.toString(16)}`;
    }

    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates a unique ID, with fallback for non-secure contexts
 */
function generateId() {
    if (window.crypto && window.crypto.randomUUID) {
        return crypto.randomUUID();
    }
    // Fallback ID generator if randomUUID is missing
    return 'id-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

async function initializeAdmin() {
    try {
        const adminHash = await hashPassword('admin');

        // Strictly respect data.json: 
        // ONLY create if users array is completely empty.
        if (!mrrData.users || mrrData.users.length === 0) {
            console.info('Initializing default admin account.');
            mrrData.users = [{
                username: 'admin',
                password: adminHash,
                role: 'admin'
            }];

            if (fileHandle) {
                try {
                    if (await fileHandle.queryPermission({ mode: 'readwrite' }) === 'granted') {
                        await saveData();
                    }
                } catch (saveErr) {
                    console.warn('Initial admin save skipped:', saveErr);
                }
            }
        }
        // If users exist, do NOTHING. This ensures custom passwords/users are preserved.
    } catch (err) {
        console.error('Error in initializeAdmin:', err);
    }
}

// --- Backup Management Logic ---

let backupCheckInterval = null;

function initBackupSystem() {
    if (backupCheckInterval) clearInterval(backupCheckInterval);

    // Check every minute
    backupCheckInterval = setInterval(checkScheduledBackups, 60000);

    // Initial UI populate
    populateBackupSchedule();
}

async function checkScheduledBackups() {
    if (!mrrData.settings.backupSettings || !mrrData.settings.backupSettings.enabled) return;
    if (!backupFileHandle) return;

    const now = new Date();
    const currentTime = now.getHours().toString().padStart(2, '0') + ':' +
        now.getMinutes().toString().padStart(2, '0');

    if (mrrData.settings.backupSettings.times.includes(currentTime)) {
        // Prevent multiple backups in the same minute
        const last = mrrData.settings.backupSettings.lastBackup;
        const today = now.toISOString().split('T')[0];
        if (last && last.startsWith(today) && last.endsWith(currentTime)) return;

        console.log(`Running scheduled backup for ${currentTime}`);
        await performBackup(`Scheduled (${currentTime})`);
    }
}

window.runManualBackup = async function () {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Permission denied: Only admins can trigger backups.', 'error');
        return;
    }
    if (!backupFileHandle) {
        showNotification('Please connect a backup file first.', 'warning');
        setupBackupFile();
        return;
    }
    await performBackup('Manual');
};

async function performBackup(type) {
    if (!backupFileHandle) return;

    try {
        const isScheduled = type && type.toLowerCase().includes('scheduled');
        let hasPermission;

        if (isScheduled) {
            const opts = { mode: 'readwrite' };
            hasPermission = (await backupFileHandle.queryPermission(opts)) === 'granted';
            if (!hasPermission) {
                updateBackupUI(false, 'Auto-backup paused — click Backup Now once to activate');
                console.warn('Scheduled backup skipped: no active permission.');
                return;
            }
        } else {
            hasPermission = await verifyPermission(backupFileHandle);
            if (!hasPermission) {
                updateBackupUI(false, 'Permission required');
                showNotification('Please allow file access when prompted, then try again.', 'error');
                return;
            }
        }


        const file = await backupFileHandle.getFile();
        const text = await file.text();
        let backupStore = { history: [] };
        try {
            if (text.trim()) {
                backupStore = JSON.parse(text);
            }
        } catch (e) {
            console.warn('Backup file was empty or invalid, initializing store.');
        }

        const snapshot = {
            id: crypto.randomUUID(),
            timestamp: new Date().toISOString(),
            type: type,
            recordCount: mrrData.mrrs.length,
            data: JSON.parse(JSON.stringify(mrrData)) // Deep clone
        };

        // Prepend to history
        backupStore.history = backupStore.history || [];
        backupStore.history.unshift(snapshot);

        // Keep only last 10
        if (backupStore.history.length > 10) {
            backupStore.history = backupStore.history.slice(0, 10);
        }

        const writable = await backupFileHandle.createWritable();
        await writable.write(JSON.stringify(backupStore, null, 2));
        await writable.close();

        mrrData.settings.backupSettings.lastBackup = snapshot.timestamp;

        // Update main data file too (best-effort — backup already written successfully above)
        try {
            await saveData();
        } catch (saveErr) {
            console.warn('Could not update timestamp in data.json, but backup was saved:', saveErr);
        }

        renderBackupHistory(backupStore.history);
        updateBackupUI(true, backupFileHandle.name);
        showNotification(`✓ Backup saved to ${backupFileHandle.name}`, 'success');

    } catch (err) {
        console.error('Backup failed:', err);
        if (err.name === 'NotAllowedError') {
            updateBackupUI(false, 'Permission denied — click Backup Now to retry');
            showNotification('Backup failed: Browser denied file access.', 'error');
        } else {
            showNotification(`Backup error: ${err.message || 'Try clicking Backup Now again'}`, 'error');
        }
    }
}

async function setupBackupFile() {
    try {
        const pickerOptions = {
            types: [{
                description: 'Backup File',
                accept: { 'application/json': ['.json'] }
            }],
            suggestedName: 'backup_data.json'
        };

        [backupFileHandle] = await window.showOpenFilePicker(pickerOptions);
        await storeFileHandle(backupFileHandle, 'backupHandle');

        const file = await backupFileHandle.getFile();
        const text = await file.text();
        let backupStore = { history: [] };
        try {
            backupStore = JSON.parse(text);
        } catch (e) { }

        updateBackupUI(true, backupFileHandle.name);
        renderBackupHistory(backupStore.history || []);
        showNotification('Backup file connected!', 'success');
    } catch (err) {
        if (err.name !== 'AbortError') showNotification('Failed to setup backup file.', 'error');
    }
}

async function checkAutoConnectBackup(providedHandle = null) {
    // This function is only called AFTER permission was already granted (via restoreSession or connectFolder).
    // It intentionally uses queryPermission only — never requestPermission.
    const handle = providedHandle || await getStoredFileHandle('backupHandle');
    if (!handle) return false;

    backupFileHandle = handle;
    try {
        const opts = { mode: 'readwrite' };
        const permission = await backupFileHandle.queryPermission(opts);

        if (permission === 'granted') {
            const file = await backupFileHandle.getFile();
            const text = await file.text();
            let backupStore = { history: [] };
            if (text.trim()) {
                try {
                    backupStore = JSON.parse(text);
                } catch (parseErr) {
                    console.warn('Backup file parse error:', parseErr);
                }
            }
            updateBackupUI(true, backupFileHandle.name);
            renderBackupHistory(backupStore.history || []);
            return true;
        } else {
            // Permission not yet active — will be granted when Restore Session is clicked
            updateBackupUI(false, 'Click "Restore Session" to reconnect');
            return false;
        }
    } catch (e) {
        console.error('Backup connect failed:', e);
        updateBackupUI(false, 'Connection error');
        return false;
    }
}

function updateBackupUI(connected, statusText) {
    if (dom.backupStatusDot) {
        dom.backupStatusDot.classList.toggle('active', connected);
    }
    if (dom.backupFileStatus) {
        dom.backupFileStatus.textContent = connected ? statusText : (statusText || 'No backup file');
    }
}

function populateBackupSchedule() {
    if (!dom.backupTimeList) return;
    dom.backupTimeList.innerHTML = '';

    const times = mrrData.settings.backupSettings.times || [];
    times.forEach(time => {
        const h24 = parseInt(time.split(':')[0]);
        const m = time.split(':')[1];
        const ampm = h24 >= 12 ? 'PM' : 'AM';
        const h12 = h24 % 12 || 12;
        const displayTime = `${h12}:${m} ${ampm}`;

        const tag = document.createElement('div');
        tag.className = 'backup-time-tag';
        tag.innerHTML = `
            ${displayTime}
            <i class="fa-solid fa-xmark time-tag-remove" onclick="window.removeBackupTime('${time}')"></i>
        `;
        dom.backupTimeList.appendChild(tag);
    });
}

window.removeBackupTime = function (time) {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Permission denied.', 'error');
        return;
    }
    mrrData.settings.backupSettings.times = mrrData.settings.backupSettings.times.filter(t => t !== time);
    populateBackupSchedule();
    saveData();
};

function renderBackupHistory(history) {
    if (!dom.backupHistoryBody) return;
    dom.backupHistoryBody.innerHTML = '';

    if (history.length === 0) {
        dom.backupHistoryBody.innerHTML = '<tr><td colspan="2" style="text-align:center; padding:20px;">No backups found.</td></tr>';
        return;
    }

    history.forEach(item => {
        const date = new Date(item.timestamp);
        const displayDate = date.toLocaleString();

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${displayDate} <small style="color:var(--text-secondary); margin-left:10px;">(${item.type})</small></td>
            <td style="text-align: right;">
                <button class="btn btn-secondary btn-sm" style="padding: 4px 10px; font-size: 11px;" onclick="window.restoreFromSnapshot('${item.id}')">
                    Restore
                </button>
                <button class="icon-btn delete" style="margin-left: 8px;" onclick="window.deleteSnapshot('${item.id}')">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        dom.backupHistoryBody.appendChild(row);
    });
}

window.restoreFromSnapshot = async function (id) {
    if (!confirm('Are you sure you want to restore this version? All current unsaved changes will be overwritten.')) return;

    try {
        const file = await backupFileHandle.getFile();
        const text = await file.text();
        const backupStore = JSON.parse(text);
        const snapshot = backupStore.history.find(s => s.id === id);

        if (snapshot) {
            mrrData = snapshot.data;
            await saveData();
            location.reload(); // Simplest way to refresh all UI
        }
    } catch (err) {
        showNotification('Restore failed.', 'error');
    }
};

window.deleteSnapshot = async function (id) {
    if (!confirm('Delete this backup snapshot?')) return;

    try {
        const file = await backupFileHandle.getFile();
        const text = await file.text();
        const backupStore = JSON.parse(text);
        backupStore.history = backupStore.history.filter(s => s.id !== id);

        const writable = await backupFileHandle.createWritable();
        await writable.write(JSON.stringify(backupStore, null, 2));
        await writable.close();

        renderBackupHistory(backupStore.history);
        showNotification('Snapshot deleted.', 'success');
    } catch (err) {
        showNotification('Delete failed.', 'error');
    }
};

// --- Settings Handlers ---

function populateSettings() {
    if (mrrData.settings) {
        dom.appNameInput.value = mrrData.settings.appName || 'MRR Manager';
        dom.lastMrrNoInput.value = mrrData.settings.lastMrrNo || 0;
    }

    // Show/Hide Administrative tools based on role
    const isAdmin = currentUser && currentUser.role === 'admin';
    const sidebarUsers = document.getElementById('sidebar-users');

    if (isAdmin) {
        if (sidebarUsers) sidebarUsers.style.display = 'flex';
        if (dom.importBtn) dom.importBtn.style.display = 'flex';
        renderUserList();
    } else {
        if (sidebarUsers) sidebarUsers.style.display = 'none';
        if (dom.importBtn) dom.importBtn.style.display = 'none';

        // If somehow on users tab, switch away
        const activeSidebarItem = document.querySelector('.settings-sidebar-item.active');
        if (activeSidebarItem && activeSidebarItem.dataset.settingsTab === 'users') {
            switchSettingsTab('general');
        }
    }
}

async function handleUserCreate(e) {
    e.preventDefault();
    if (currentUser.role !== 'admin') {
        showNotification('Unauthorized action!', 'error');
        return;
    }

    const username = dom.newUsername.value.trim();
    const password = dom.newUserPass.value.trim();
    const role = dom.newUserRole.value;

    if (mrrData.users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
        showNotification('Username already exists!', 'error');
        return;
    }

    const hashedPass = await hashPassword(password);
    mrrData.users.push({
        username,
        password: hashedPass,
        role
    });

    await saveData();
    showNotification(`User "${username}" created successfully!`, 'success');
    renderUserList();

    dom.newUserPass.value = '';
    dom.newUsername.value = '';
}



async function handleFactoryReset() {
    if (!fileHandle) {
        showNotification('No database connected. Nothing to reset.', 'error');
        return;
    }

    const confirmMsg = "CRITICAL WARNING: This will DELETE ALL MRR records, settings, and users (except for a new default admin). \n\nAre you absolutely sure you want to proceed?";

    if (!confirm(confirmMsg)) return;

    try {
        // 2. Clear MRR Data
        mrrData = {
            mrrs: [],
            settings: {
                appName: 'MRR Manager',
                lastMrrNo: 1043
            },
            masterData: { buyers: [], suppliers: [], receivers: [], items: [] },
            users: []
        };

        // 3. Re-initialize Admin
        await initializeAdmin();

        // 4. Save Cleared Data
        await saveData();

        // 5. Logout
        showNotification('Factory Reset complete. Session cleared.', 'success');
        handleLogout();

    } catch (err) {
        console.error('Factory reset failed:', err);
        showNotification('Reset failed during save sequence.', 'error');
    }
}

function renderUserList() {
    if (!dom.userListBody) return;
    dom.userListBody.innerHTML = '';

    mrrData.users.forEach(user => {
        const row = document.createElement('tr');
        const isSelf = user.username === currentUser.username;

        row.innerHTML = `
            <td style="font-weight: 500;">${user.username} ${isSelf ? '<small style="color:var(--accent-color)">(You)</small>' : ''}</td>
            <td>
                <select class="custom-select" style="padding: 4px 8px; font-size: 11px; height: 28px;" 
                    onchange="window.updateUserRole('${user.username}', this.value)" 
                    ${isSelf ? 'disabled' : ''}>
                    <option value="user" ${user.role === 'user' ? 'selected' : ''}>User</option>
                    <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
                </select>
            </td>
            <td>
                <div class="action-buttons">
                    <button class="icon-btn delete" onclick="window.deleteUser('${user.username}')" 
                        title="Delete User" ${isSelf ? 'disabled' : ''}>
                        <i class="fa-solid fa-user-minus"></i>
                    </button>
                </div>
            </td>
        `;
        dom.userListBody.appendChild(row);
    });
}

window.updateUserRole = async function (username, newRole) {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Unauthorized action', 'error');
        return;
    }

    const user = mrrData.users.find(u => u.username === username);
    if (user) {
        user.role = newRole;
        await saveData();
        showNotification(`Role for "${username}" updated to ${newRole}`, 'success');
        renderUserList();
    }
};

window.deleteUser = async function (username) {
    if (!currentUser || currentUser.role !== 'admin') {
        showNotification('Unauthorized action', 'error');
        return;
    }
    if (username === currentUser.username) {
        showNotification("You cannot delete yourself!", "error");
        return;
    }

    if (!confirm(`Are you sure you want to delete user "${username}"?`)) return;

    mrrData.users = mrrData.users.filter(u => u.username !== username);
    await saveData();
    showNotification(`User "${username}" deleted successfully.`, 'success');
    renderUserList();
};

function handleLogout() {
    // Clear session storage
    sessionStorage.removeItem('mrr_auth_user');
    currentUser = null;

    // Reset UI to login screen
    dom.loginOverlay.style.display = 'flex';
    dom.appContainer.style.display = 'none';

    // Hide Profile Header
    if (dom.userProfileHeader) dom.userProfileHeader.style.display = 'none';

    // Reset login form
    dom.loginUser.value = '';
    dom.loginPass.value = '';

    showNotification('Logged out successfully.', 'success');
}

// Global helper for header "Change Password" link
window.openSecuritySettings = function () {
    // 1. Switch to Settings tab
    switchTab('settings');

    // 2. Find and click Security sidebar item
    const securityTabItem = document.querySelector('.settings-sidebar-item[data-settings-tab="security"]');
    if (securityTabItem) securityTabItem.click();

    // 3. Scroll to password form
    setTimeout(() => {
        if (dom.passwordForm) {
            dom.passwordForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // Focus on current password field
            if (dom.currentPass) dom.currentPass.focus();
        }
    }, 300);
};

async function handleSettingsSave(e) {
    e.preventDefault();
    const newName = dom.appNameInput.value.trim();
    const newLastNo = parseInt(dom.lastMrrNoInput.value);

    if (!newName) return;

    mrrData.settings.appName = newName;
    if (!isNaN(newLastNo)) {
        mrrData.settings.lastMrrNo = newLastNo;
    }

    updateAppBranding();
    await saveData();
    showNotification('General settings saved!', 'success');
}

async function handlePasswordChange(e) {
    e.preventDefault();
    const currentPass = dom.currentPass.value;
    const newPass = dom.newPass.value;
    const confirmPass = dom.confirmPass.value;

    if (newPass !== confirmPass) {
        showNotification('Passwords do not match!', 'error');
        return;
    }

    if (newPass.length < 4) {
        showNotification('Password must be at least 4 characters!', 'error');
        return;
    }

    // Verify current password
    if (!currentUser || !currentUser.username) {
        showNotification('Session error. Please log in again.', 'error');
        return;
    }

    const hashedCurrent = await hashPassword(currentPass);
    const userIndex = mrrData.users.findIndex(u =>
        u.username.toLowerCase() === currentUser.username.toLowerCase() &&
        u.password === hashedCurrent
    );

    if (userIndex === -1) {
        showNotification('Incorrect current password!', 'error');
        return;
    }

    // Update password
    mrrData.users[userIndex].password = await hashPassword(newPass);
    await saveData();

    // Update local session as well (optional but good for consistency)
    const updatedUser = { ...mrrData.users[userIndex] };
    delete updatedUser.password; // Don't store hash in session if possible, but currently we store the full object in enterApp
    // Re-assign to currentUser to keep it in sync
    currentUser = mrrData.users[userIndex];
    sessionStorage.setItem('mrr_auth_user', JSON.stringify(currentUser));

    // Clear form
    dom.currentPass.value = '';
    dom.newPass.value = '';
    dom.confirmPass.value = '';

    showNotification('Password updated successfully!', 'success');
}

function updateAppBranding() {
    const appName = (mrrData.settings && mrrData.settings.appName) || 'MRR Manager';
    dom.appTitle.innerHTML = `${appName} <span class="pro-badge">Pro</span>`;
}


// --- Master Data / Dropdowns ---

function updateMasterData(entry, save = false) {
    if (!mrrData.masterData) {
        mrrData.masterData = { buyers: [], suppliers: [], receivers: [], items: [] };
    }

    const { buyers, suppliers, receivers, items } = mrrData.masterData;

    // Helper to add unique (case-insensitive check, original case storage)
    const addUnique = (list, val) => {
        if (!val) return;
        const exists = list.some(item => item.toLowerCase() === val.toLowerCase());
        if (!exists) list.push(val);
    };

    addUnique(buyers, entry.buyerName);
    addUnique(suppliers, entry.supplierName);
    addUnique(receivers, entry.receiver);
    addUnique(items, entry.itemName);

    // Sort lists alphabetically
    buyers.sort();
    suppliers.sort();
    receivers.sort();
    items.sort();

    if (save) {
        // Dropdowns will be refreshed on save() call which usually follows this
        // But if we want immediate UI update before save completes:
        populateDropdowns();
    }
}

function populateDropdowns() {
    if (!mrrData.masterData) return;

    const { buyers, suppliers, receivers, items } = mrrData.masterData;

    const updateList = (id, list) => {
        const datalist = document.getElementById(id);
        if (!datalist) return;
        datalist.innerHTML = '';
        list.forEach(item => {
            const option = document.createElement('option');
            option.value = item;
            datalist.appendChild(option);
        });
    };

    updateList('buyerList', buyers);
    updateList('supplierList', suppliers);
    updateList('receiverList', receivers);
    updateList('itemList', items);
}

function initSettingsTabs() {
    const sidebarItems = document.querySelectorAll('.settings-sidebar-item');
    sidebarItems.forEach(item => {
        item.addEventListener('click', () => {
            const tabId = item.dataset.settingsTab;
            if (tabId) switchSettingsTab(tabId);
        });
    });
}

function switchSettingsTab(tabId) {
    // Update sidebar items
    document.querySelectorAll('.settings-sidebar-item').forEach(item => {
        item.classList.toggle('active', item.dataset.settingsTab === tabId);
    });

    // Update panels
    document.querySelectorAll('.settings-panel').forEach(panel => {
        panel.classList.remove('active');
    });

    const targetPanel = document.getElementById(`panel-${tabId}`);
    if (targetPanel) {
        targetPanel.classList.add('active');
    }
}
