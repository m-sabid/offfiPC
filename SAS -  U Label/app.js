/**
 * Label Store ERP - Main Application Logic
 * Architecture: Store (Data) -> Logic (Business Rules) -> UI (Rendering)
 * NOW USING: File System Access API for Local JSON persistence
 */

// --- UTILS ---
const uuid = () => Date.now().toString(36) + Math.random().toString(36).substr(2);
const formatNum = (num) => new Intl.NumberFormat().format(num);
const formatTime = (timeStr) => {
    if (!timeStr) return '';
    const [h, m] = timeStr.split(':');
    const hh = parseInt(h);
    const suffix = hh >= 12 ? 'PM' : 'AM';
    const hour = ((hh + 11) % 12 + 1);
    return `${hour}:${m} ${suffix}`;
};

// --- DATA STORE (FILE SYSTEM ACCESS + INDEXEDDB) ---
const DB_NAME = 'LabelStoreDB';
const DB_STORE = 'handles';

const IDB = {
    open() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(DB_STORE)) {
                    db.createObjectStore(DB_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    },
    async set(key, value) {
        const db = await this.open();
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(value, key);
        return new Promise(resolve => tx.oncomplete = resolve);
    },
    async get(key) {
        const db = await this.open();
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(key);
        return new Promise(resolve => {
            req.onsuccess = () => resolve(req.result);
        });
    }
};

class FileStore {
    constructor() {
        this.data = {
            settings: { appName: 'Label Store' },
            labels: [],
            lines: [],
            requisitions: []
        };
        this.fileHandle = null;
        this.backupHandle = null;
        this.dirHandle = null;
    }

    // Try to restore handle from IndexedDB on init
    async restore() {
        try {
            const dHandle = await IDB.get('dirHandle');
            if (dHandle) {
                this.dirHandle = dHandle;
                const opts = { mode: 'readwrite' };
                if ((await dHandle.queryPermission(opts)) === 'granted') {
                    await this.resolveFilesFromDir();
                    await this.load();
                } else {
                    // Stay in Auto-Load mode but keep handle for easy Auth
                    await this.load(); // Fallback to fetch inside load()
                }
            } else {
                await this.load(); // Try fetching data
            }
        } catch (err) {
            console.warn('Restore failed, falling back to fetch:', err);
            await this.load();
        }
    }

    async connect() {
        try {
            this.dirHandle = await window.showDirectoryPicker();
            await IDB.set('dirHandle', this.dirHandle);
            await this.resolveFilesFromDir();
            await this.load();
            UI.renderAll();
            return true;
        } catch (err) {
            console.error('Connection failed:', err);
            if (err.name !== 'AbortError') alert('Error: ' + err.message);
            return false;
        }
    }

    async load() {
        try {
            if (!this.fileHandle) {
                // Fallback: Try to fetch data.json automatically
                const response = await fetch('./data.json');
                if (response.ok) {
                    const raw = await response.json();
                    this.data = this.processRawData(raw);
                    this.normalizeData();
                    UI.renderAll();
                    UI.applySettings();
                    UI.updateConnectionStatus(false, false, true); // Auto-Loaded
                }
                return;
            }

            // Ensure we have permission for the handle
            const opts = { mode: 'readwrite' };
            if ((await this.fileHandle.queryPermission(opts)) !== 'granted') {
                const perm = await this.fileHandle.requestPermission(opts);
                if (perm !== 'granted') return;
            }

            const file = await this.fileHandle.getFile();
            const text = await file.text();
            const raw = JSON.parse(text);
            this.data = this.processRawData(raw);
            this.normalizeData();

            UI.renderAll();
            UI.applySettings();
            UI.updateConnectionStatus(true);

            // Validate session against real data
            Auth.checkSession(false);
        } catch (err) {
            console.error('Unified Load Error:', err);
        }
    }

    normalizeData() {
        if (!this.data) return;
        if (!this.data.settings) this.data.settings = { appName: 'Label Store' };
        if (!this.data.settings.backupTimes) this.data.settings.backupTimes = ['10:00', '18:00'];
        localStorage.setItem('cachedAppName', this.data.settings.appName);

        if (!Array.isArray(this.data.lines)) this.data.lines = [];
        if (!Array.isArray(this.data.labels)) this.data.labels = [];
        if (!Array.isArray(this.data.requisitions)) this.data.requisitions = [];
        if (!Array.isArray(this.data.users)) this.data.users = [];
    }

    processRawData(raw) {
        if (Array.isArray(raw)) {
            console.warn('Data format: Array. Migrating labels...');
            // If it's an array, assume these are labels
            return {
                settings: { appName: 'Label Store' },
                labels: raw,
                requisitions: [],
                lines: [],
                users: []
            };
        }
        return raw;
    }

    async save() {
        if (!this.fileHandle || !this.dirHandle) {
            if (confirm('Connection needed to save changes. Connect project folder now?')) {
                const connected = await this.connect();
                if (!connected) return false;
            } else {
                return false;
            }
        }

        try {
            const writable = await this.fileHandle.createWritable();
            await writable.write(JSON.stringify(this.data, null, 2));
            await writable.close();
            console.log('Database saved');
            return true;
        } catch (err) {
            console.error('Save failed:', err);
            if (err.name === 'NotAllowedError') {
                if (confirm('Permission needed to save. Re-authorize folder?')) {
                    await this.connect();
                    return this.save();
                }
            } else {
                alert('Save failed: ' + err.message);
            }
            return false;
        }
    }

    async saveSettings(settings) {
        this.data.settings = { ...this.data.settings, ...settings };
        // Cache locally too
        if (settings.appName) localStorage.setItem('cachedAppName', settings.appName);
        await this.save();
        UI.applySettings();
    }

    getSettings() {
        return this.data.settings || { appName: 'Label Store' };
    }

    // CRUD - USERS
    getUsers() { return this.data.users || []; }

    async addUser(user) {
        if (!this.data.users) this.data.users = [];
        if (this.data.users.find(u => u.username === user.username)) {
            alert('Username already exists!');
            return false;
        }
        this.data.users.push(user);
        await this.save();
        return true;
    }

    async updateUser(user) {
        const idx = this.data.users.findIndex(u => u.username === user.username);
        if (idx !== -1) {
            this.data.users[idx] = { ...this.data.users[idx], ...user };
            await this.save();
            return true;
        }
        return false;
    }

    async deleteUser(username) {
        if (username === 'admin') {
            alert('Cannot delete the main Admin user!');
            return false;
        }
        if (confirm(`Delete user "${username}"?`)) {
            this.data.users = this.data.users.filter(u => u.username !== username);
            await this.save();
            return true;
        }
        return false;
    }

    // CRUD - LABELS
    getLabels() { return this.data.labels || []; }
    getLabelById(id) { return this.data.labels.find(l => l.id === id); }

    async addOrUpdateLabel(labelData) {
        if (!labelData.name) {
            console.error('Lable Name is required');
            return;
        }
        if (labelData.id) {
            const idx = this.data.labels.findIndex(l => l.id === labelData.id);
            if (idx !== -1) {
                this.data.labels[idx] = { ...this.data.labels[idx], ...labelData };
            }
        } else {
            this.data.labels.push({ ...labelData, id: uuid() });
        }
        await this.save();
        UI.renderAll();
    }

    async deleteLabel(id) {
        if (!Auth.isAdmin()) { alert('Access Denied: Admins only.'); return; }
        if (confirm('Delete this label?')) {
            const backup = JSON.parse(JSON.stringify(this.data.labels));
            this.data.labels = this.data.labels.filter(l => l.id !== id);

            // Optimistic UI Update
            UI.renderInventory();
            UI.renderDashboard();
            UI.renderRequisitions();

            if (!(await this.save())) {
                console.error('Save failed, reverting changes');
                this.data.labels = backup;
                UI.renderAll();
                alert('Failed to delete: Could not save to disk. Check permissions.');
            }
        }
    }

    // CRUD - LINES
    getLines() { return this.data.lines || []; }
    getLineById(id) { return (this.data.lines || []).find(l => l.id === id); }
    getLineByName(name) { return (this.data.lines || []).find(l => l.name === name); }

    async addOrUpdateLine(lineData) {
        if (!lineData.name) {
            console.error('Line Name is required');
            return;
        }
        if (!this.data.lines) this.data.lines = [];
        if (lineData.id) {
            const idx = this.data.lines.findIndex(l => l.id === lineData.id);
            if (idx !== -1) {
                this.data.lines[idx] = { ...this.data.lines[idx], ...lineData };
            }
        } else {
            this.data.lines.push({ ...lineData, id: uuid() });
        }
        await this.save();
        UI.renderAll();
    }

    async deleteLine(id) {
        if (!Auth.isAdmin()) { alert('Access Denied: Admins only.'); return; }
        // Removed confirm to ensure User Gesture is preserved for Permission Request
        const backup = JSON.parse(JSON.stringify(this.data.lines || []));
        this.data.lines = (this.data.lines || []).filter(l => l.id !== id);

        // Optimistic UI Update
        UI.renderLines();
        UI.populateLineDropdown();

        if (!(await this.save())) {
            console.error('Save failed, reverting changes');
            this.data.lines = backup;
            UI.renderAll();
            alert('Failed to delete: Could not save to disk.');
        }
    }

    // CRUD - REQUISITIONS
    getRequisitions() { return this.data.requisitions || []; }

    async addRequisition(req) {
        if (req.id) {
            const oldReq = this.data.requisitions.find(r => r.id === req.id);
            if (oldReq) await this.updateStock(oldReq.labelId, oldReq.issuedQty);
            const idx = this.data.requisitions.findIndex(r => r.id === req.id);
            if (idx !== -1) this.data.requisitions[idx] = req;
        } else {
            req.id = uuid();
            this.data.requisitions.unshift(req);
        }
        await this.updateStock(req.labelId, -req.issuedQty);
        await this.save();
        UI.renderAll();
    }

    async deleteRequisition(id) {
        if (!Auth.isAdmin()) { alert('Access Denied: Admins only.'); return; }
        const req = this.data.requisitions.find(r => r.id === id);
        if (!req) return;
        if (confirm('Delete requisition and restore stock?')) {
            const backupReqs = JSON.parse(JSON.stringify(this.data.requisitions));
            const backupLabels = JSON.parse(JSON.stringify(this.data.labels));

            await this.updateStock(req.labelId, req.issuedQty);
            this.data.requisitions = this.data.requisitions.filter(r => r.id !== id);

            // Optimistic UI Update
            UI.renderRequisitions();
            UI.renderInventory();
            UI.renderDashboard();

            if (!(await this.save())) {
                console.error('Save failed, reverting changes');
                this.data.requisitions = backupReqs;
                this.data.labels = backupLabels;
                UI.renderAll();
                alert('Failed to delete: Could not save to disk.');
            }
        }
    }

    async updateStock(labelId, quantityChange) {
        const label = this.getLabelById(labelId);
        if (label) {
            label.stock += quantityChange;
        }
    }

    getLineBalance(lineNo, labelId, excludeReqId = null) {
        if (!lineNo || !labelId) return 0;
        const relevantReqs = this.data.requisitions.filter(r =>
            (r.lineNo || '').toLowerCase() === lineNo.toLowerCase() &&
            r.labelId === labelId &&
            r.id !== excludeReqId
        );
        return relevantReqs.reduce((acc, r) => acc + (r.issuedQty - r.requestedQty), 0);
    }


    async resolveFilesFromDir() {
        if (!this.dirHandle) return;
        try {
            this.fileHandle = await this.dirHandle.getFileHandle('data.json', { create: false });
            await IDB.set('dbHandle', this.fileHandle);
        } catch (e) { console.log('data.json not found in dir'); }

        try {
            this.backupHandle = await this.dirHandle.getFileHandle('backup_data.json', { create: false });
            await IDB.set('backupHandle', this.backupHandle);
        } catch (e) {
            try {
                this.backupHandle = await this.dirHandle.getFileHandle('backup_data.json', { create: true });
                await IDB.set('backupHandle', this.backupHandle);
            } catch (e2) { console.error('Could not create backup_data.json'); }
        }
    }


    async performBackup() {
        if (!this.backupHandle) return false;
        try {
            const opts = { mode: 'readwrite' };
            if ((await this.backupHandle.queryPermission(opts)) !== 'granted') {
                const perm = await this.backupHandle.requestPermission(opts);
                if (perm !== 'granted') return false;
            }

            const file = await this.backupHandle.getFile();
            const text = await file.text();
            let history = [];
            try {
                history = JSON.parse(text);
                if (!Array.isArray(history)) history = [];
            } catch (e) { history = []; }

            const snapshot = {
                timestamp: new Date().toISOString(),
                data: JSON.parse(JSON.stringify(this.data))
            };

            history.unshift(snapshot);
            // Keep only last 50 backups to avoid file bloat
            if (history.length > 50) history = history.slice(0, 50);

            const writable = await this.backupHandle.createWritable();
            await writable.write(JSON.stringify(history, null, 2));
            await writable.close();
            return true;
        } catch (err) {
            console.error('Backup failed:', err);
            return false;
        }
    }

    async getBackupHistory() {
        if (!this.backupHandle) return [];
        try {
            const opts = { mode: 'readwrite' };
            if ((await this.backupHandle.queryPermission(opts)) !== 'granted') return [];
            const file = await this.backupHandle.getFile();
            const text = await file.text();
            const history = JSON.parse(text);
            return Array.isArray(history) ? history : [];
        } catch (e) { return []; }
    }

    async restoreFromHistory(timestamp) {
        if (!confirm('Are you sure you want to restore data from this backup? Current data will be replaced.')) return;
        try {
            const history = await this.getBackupHistory();
            const snapshot = history.find(h => h.timestamp === timestamp);
            if (snapshot) {
                this.data = snapshot.data;
                await this.save();
                UI.renderAll();
                alert('Database restored successfully!');
            }
        } catch (err) {
            alert('Restore failed: ' + err.message);
        }
    }

    async deleteBackupFromHistory(timestamp) {
        if (!confirm('Are you sure you want to delete this backup permanently?')) return;
        try {
            const history = await this.getBackupHistory();
            const filtered = history.filter(h => h.timestamp !== timestamp);

            const writable = await this.backupHandle.createWritable();
            await writable.write(JSON.stringify(filtered, null, 2));
            await writable.close();

            UI.renderSettings();
            alert('Backup deleted!');
        } catch (err) {
            alert('Delete failed: ' + err.message);
        }
    }
}

const store = new FileStore();

// --- AUTH SYSTEM ---
const Auth = {
    user: null,
    init() {
        this.bindEvents();
        this.checkSession(true);
    },
    bindEvents() {
        document.getElementById('login-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.login(document.getElementById('login-username').value, document.getElementById('login-password').value);
        });
        document.getElementById('btn-logout').addEventListener('click', () => {
            if (confirm('Are you sure you want to logout?')) this.logout();
        });
    },
    login(username, password) {
        let users = store.data.users || [];
        if (username === 'admin' && !users.find(u => u.username === 'admin')) {
            users.push({ username: 'admin', password: 'admin', role: 'admin', name: 'System Admin' });
        }
        const user = users.find(u => u.username === username && u.password === password);
        if (user) this.startSession(user);
        else alert('Invalid Credentials!');
    },
    startSession(user) {
        this.user = user;
        localStorage.setItem('session_user', JSON.stringify(user));
        this.onLoginSuccess();
    },
    checkSession(isStartup = false) {
        const sessionData = localStorage.getItem('session_user');
        if (!sessionData) return;
        try {
            const savedUser = JSON.parse(sessionData);
            if (isStartup) {
                this.user = savedUser;
                this.onLoginSuccess();
                return;
            }
            const users = store.data.users || [];
            if (savedUser.username === 'admin' && !users.find(u => u.username === 'admin')) {
                users.push({ username: 'admin', password: 'admin', role: 'admin', name: 'System Admin' });
            }
            const dbUser = users.find(u => u.username === savedUser.username);
            if (!dbUser) { this.logout(); }
            else { this.user = dbUser; this.applyPermissions(); }
        } catch (e) { this.logout(); }
    },
    logout() {
        this.user = null;
        localStorage.removeItem('session_user');
        document.querySelector('.app-container').style.display = 'none';
        document.getElementById('login-screen').style.display = 'flex';
        document.getElementById('login-form').reset();
    },
    onLoginSuccess() {
        document.getElementById('login-screen').style.display = 'none';
        document.querySelector('.app-container').style.display = 'flex';
        document.querySelector('.user-profile .avatar').textContent = this.user.name.charAt(0).toUpperCase();
        this.applyPermissions();
        store.restore();
    },
    applyPermissions() {
        const isAdmin = this.user.role === 'admin';
        const settingsNavItem = document.querySelector('[data-view="settings"]');
        if (settingsNavItem) settingsNavItem.style.display = isAdmin ? 'flex' : 'none';
        document.body.classList.toggle('role-admin', isAdmin);
        document.body.classList.toggle('role-user', !isAdmin);
        const invAddSection = document.querySelector('.add-section');
        if (invAddSection) invAddSection.style.display = isAdmin ? 'block' : 'none';
        const splitView = document.querySelector('.split-view');
        if (splitView) splitView.style.gridTemplateColumns = isAdmin ? '2fr 1fr' : '1fr';
    },
    isAdmin() { return this.user && this.user.role === 'admin'; }
};

// --- UI CONTROLLER ---
const UI = {
    state: { theme: 'light', reqSearch: '', invSearch: '' },
    async init() {
        this.bindEvents();
        this.loadTheme();

        // Load Brand Name from Cache if available
        const cachedName = localStorage.getItem('cachedAppName') || 'Label Store';
        document.querySelectorAll('.brand span').forEach(el => el.textContent = cachedName);

        Auth.init();
        await store.restore(); // Instant data loading from IDB or fetch
        this.initSmartGesture();
        this.initAutoBackup();
    },

    initSmartGesture() {
        // Automatic re-authorization on FIRST user interaction anywhere
        const handler = async () => {
            if (store.dirHandle && (await store.dirHandle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
                try {
                    const perm = await store.dirHandle.requestPermission({ mode: 'readwrite' });
                    if (perm === 'granted') {
                        await store.resolveFilesFromDir();
                        await store.load();
                    }
                } catch (err) {
                    console.warn('Silent re-auth failed:', err);
                }
            }
            window.removeEventListener('click', handler);
        };
        window.addEventListener('click', handler, { once: true });
    },
    loadTheme() {
        const stored = localStorage.getItem('theme') || 'light';
        this.setTheme(stored);
    },
    setTheme(theme) {
        this.state.theme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        const icon = document.getElementById('theme-toggle').querySelector('ion-icon');
        if (icon) icon.setAttribute('name', theme === 'dark' ? 'sunny-outline' : 'moon-outline');
    },
    applySettings() {
        const settings = store.getSettings();
        const brand = settings.appName || 'Label Store';
        document.querySelectorAll('.brand span').forEach(el => el.textContent = brand);
        document.getElementById('setting-app-name').value = brand;
    },
    bindEvents() {
        document.getElementById('btn-connect').addEventListener('click', () => store.connect());
        document.getElementById('btn-reload-db').addEventListener('click', () => {
            !store.fileHandle ? store.connect() : store.load();
        });
        document.getElementById('theme-toggle').addEventListener('click', () => {
            this.setTheme(this.state.theme === 'dark' ? 'light' : 'dark');
        });
        document.getElementById('settings-form').addEventListener('submit', (e) => {
            e.preventDefault();
            store.saveSettings({ appName: document.getElementById('setting-app-name').value });
            alert('Settings Saved!');
        });


        const btnBackupNow = document.getElementById('btn-backup-now');
        if (btnBackupNow) {
            btnBackupNow.addEventListener('click', async () => {
                const btn = btnBackupNow;
                const originalText = btn.innerHTML;
                btn.disabled = true;
                btn.innerHTML = '<ion-icon name="sync-outline" class="rotate"></ion-icon> Backing up...';

                if (await store.performBackup()) {
                    alert('Backup successful!');
                    UI.renderSettings();
                } else {
                    alert('Backup failed. Please check permissions.');
                }
                btn.disabled = false;
                btn.innerHTML = originalText;
            });
        }

        const btnAddBackupTime = document.getElementById('btn-add-backup-time');
        if (btnAddBackupTime) {
            btnAddBackupTime.addEventListener('click', () => {
                const timeInput = document.getElementById('new-backup-time');
                const time = timeInput.value;
                if (!time) return;

                const settings = store.getSettings();
                if (!settings.backupTimes.includes(time)) {
                    settings.backupTimes.push(time);
                    settings.backupTimes.sort();
                    store.saveSettings({ backupTimes: settings.backupTimes });
                    UI.renderSettings();
                }
                timeInput.value = '';
            });
        }
        document.querySelectorAll('.nav-item').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                document.querySelectorAll('.nav-item').forEach(l => l.classList.remove('active'));
                document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
                link.classList.add('active');
                const viewId = link.getAttribute('data-view');
                document.getElementById(`view-${viewId}`).classList.add('active');
                document.getElementById('page-title').textContent = link.textContent.trim();
                // If switching to settings, refresh list
                if (viewId === 'settings') this.renderSettings();
            });
        });
        document.getElementById('req-search').addEventListener('input', (e) => {
            this.state.reqSearch = e.target.value.toLowerCase();
            this.renderRequisitions();
        });
        document.getElementById('inv-search').addEventListener('input', (e) => {
            this.state.invSearch = e.target.value.toLowerCase();
            this.renderInventory();
        });

        document.getElementById('req-no').addEventListener('input', () => this.checkDuplicateReqNo());

        document.getElementById('add-label-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const id = document.getElementById('edit-label-id').value;
            store.addOrUpdateLabel({
                id: id || null,
                name: document.getElementById('new-label-name').value,
                packetSize: parseInt(document.getElementById('new-label-packet').value),
                stock: parseInt(document.getElementById('new-label-stock').value)
            });
            e.target.reset();
            document.getElementById('edit-label-id').value = '';
            document.getElementById('btn-cancel-edit-label').style.display = 'none';
        });

        // Dynamic Social Media Fields
        document.getElementById('btn-add-social').addEventListener('click', () => this.addSocialField());

        document.getElementById('add-line-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const id = document.getElementById('edit-line-id').value;
            const name = document.getElementById('new-line-name').value.trim();

            if (!name) {
                alert('Line Name is required!');
                return;
            }

            // Collect social media data
            const socialEntries = [];
            document.querySelectorAll('.social-field-row').forEach(row => {
                const platform = row.querySelector('select').value;
                const value = row.querySelector('.social-value').value.trim();
                const countryCode = row.querySelector('.social-country-code').value.trim();
                if (platform && value) {
                    socialEntries.push({ platform, value, countryCode });
                }
            });

            store.addOrUpdateLine({
                id: id || null,
                name: name,
                inputMan: document.getElementById('new-line-man').value,
                phone: document.getElementById('new-line-phone').value,
                idNo: document.getElementById('new-line-idno').value,
                location: document.getElementById('new-line-loc').value,
                social: socialEntries
            });
            e.target.reset();
            document.getElementById('social-media-container').querySelectorAll('.social-field-row').forEach(r => r.remove());
            document.getElementById('edit-line-id').value = '';
            document.getElementById('btn-cancel-edit-line').style.display = 'none';
            document.getElementById('btn-save-line').textContent = 'Add/Update Line';
        });
        document.getElementById('btn-cancel-edit-label').addEventListener('click', (e) => {
            document.getElementById('add-label-form').reset();
            document.getElementById('edit-label-id').value = '';
            e.target.style.display = 'none';
        });
        document.getElementById('user-form').addEventListener('submit', (e) => UI.handleUserSubmit(e));


        document.getElementById('btn-cancel-edit-line').addEventListener('click', (e) => {
            document.getElementById('add-line-form').reset();
            document.getElementById('social-media-container').querySelectorAll('.social-field-row').forEach(r => r.remove());
            document.getElementById('edit-line-id').value = '';
            document.getElementById('btn-save-line').textContent = 'Add/Update Line';
            e.target.style.display = 'none';
        });

        // Requisition Helpers
        const labelSelect = document.getElementById('req-label-type');
        const lineSelect = document.getElementById('req-line');
        const updateBalance = () => UI.calcRequisition();

        lineSelect.addEventListener('change', (e) => {
            const lineName = e.target.value;
            const line = store.getLineByName(lineName);
            if (line) {
                document.getElementById('req-man').value = line.inputMan;
            }
            updateBalance();
        });

        labelSelect.addEventListener('change', (e) => {
            const label = store.getLabelById(e.target.value);
            if (label) {
                document.getElementById('req-packet-size').value = label.packetSize;
                updateBalance();
            }
        });
        ['req-line', 'req-packets-issued', 'req-requested', 'req-retail-pcs'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('input', updateBalance);
                if (id === 'req-line') el.addEventListener('change', updateBalance);
            }
        });
        document.getElementById('requisition-form').addEventListener('submit', (e) => {
            e.preventDefault();
            UI.handleRequisitionSubmit();
        });
    },

    addSocialField(platform = 'WhatsApp', value = '', countryCode = '+88') {
        const container = document.getElementById('social-media-container');
        const row = document.createElement('div');
        row.className = 'social-field-row';

        const isNumberRelated = (p) => p === 'WhatsApp' || p === 'Telegram';

        row.innerHTML = `
            <select style="margin-top: 0;">
                <option value="WhatsApp" ${platform === 'WhatsApp' ? 'selected' : ''}>WhatsApp</option>
                <option value="Facebook" ${platform === 'Facebook' ? 'selected' : ''}>Facebook</option>
                <option value="Messenger" ${platform === 'Messenger' ? 'selected' : ''}>Messenger</option>
                <option value="Instagram" ${platform === 'Instagram' ? 'selected' : ''}>Instagram</option>
                <option value="Telegram" ${platform === 'Telegram' ? 'selected' : ''}>Telegram</option>
                <option value="Other" ${platform === 'Other' ? 'selected' : ''}>Other</option>
            </select>
            <input type="text" class="social-country-code" placeholder="+88" value="${countryCode}" 
                   style="width: 65px; display: ${isNumberRelated(platform) ? 'block' : 'none'};">
            <input type="text" class="social-value" placeholder="${isNumberRelated(platform) ? 'Number' : 'Username/Number'}" value="${value}">
            <button type="button" class="btn btn-remove-social" onclick="this.parentElement.remove()">
                <ion-icon name="close-outline"></ion-icon>
            </button>
        `;

        const select = row.querySelector('select');
        const ccInput = row.querySelector('.social-country-code');
        const valInput = row.querySelector('.social-value');

        select.addEventListener('change', (e) => {
            const related = isNumberRelated(e.target.value);
            ccInput.style.display = related ? 'block' : 'none';
            valInput.placeholder = related ? 'Number' : 'Username/Number';
        });

        container.appendChild(row);
    },

    calcRequisition() {
        const labelId = document.getElementById('req-label-type').value;
        const lineNo = document.getElementById('req-line').value.trim();
        const editId = document.getElementById('edit-req-id').value;
        const packetSize = parseInt(document.getElementById('req-packet-size').value) || 0;
        const packetsIssued = parseFloat(document.getElementById('req-packets-issued').value) || 0;
        const retailPcs = parseInt(document.getElementById('req-retail-pcs').value) || 0;
        const requested = parseInt(document.getElementById('req-requested').value) || 0;

        const prevBalance = store.getLineBalance(lineNo, labelId, editId);
        document.getElementById('req-prev-balance').value = prevBalance;
        const totalIssued = Math.round(packetSize * packetsIssued) + retailPcs;
        document.getElementById('req-issued-calc').value = totalIssued;
        document.getElementById('req-balance').value = prevBalance + (totalIssued - requested);
    },

    checkDuplicateReqNo() {
        const input = document.getElementById('req-no');
        const warning = document.getElementById('req-no-warning');
        const reqNo = input.value.trim();
        const id = document.getElementById('edit-req-id').value;

        if (!reqNo) {
            input.classList.remove('is-invalid');
            warning.style.display = 'none';
            return false;
        }

        const isDuplicate = store.getRequisitions().some(r => r.reqNo === reqNo && r.id !== id);

        if (isDuplicate) {
            input.classList.add('is-invalid');
            warning.textContent = 'Requisition No already exists!';
            warning.style.display = 'block';
            return true;
        } else {
            input.classList.remove('is-invalid');
            warning.style.display = 'none';
            return false;
        }
    },

    async handleRequisitionSubmit() {
        const id = document.getElementById('edit-req-id').value;
        const reqNo = document.getElementById('req-no').value.trim();
        const balance = parseInt(document.getElementById('req-balance').value);

        if (this.checkDuplicateReqNo()) {
            return; // Prevent submit if duplicate
        }

        const req = {
            id: id || null,
            reqNo: reqNo,
            lineNo: document.getElementById('req-line').value,
            inputMan: document.getElementById('req-man').value,
            labelId: document.getElementById('req-label-type').value,
            labelName: store.getLabelById(document.getElementById('req-label-type').value).name,
            requestedQty: parseInt(document.getElementById('req-requested').value),
            issuedQty: parseInt(document.getElementById('req-issued-calc').value),
            balance: balance,
            retailPcs: parseInt(document.getElementById('req-retail-pcs').value) || 0,
            timestamp: new Date().toISOString()
        };
        await store.addRequisition(req);
        document.getElementById('new-req-modal').classList.remove('open');
        document.getElementById('requisition-form').reset();
        document.getElementById('edit-req-id').value = '';
    },

    updateConnectionStatus(connected, permissionNeeded = false, autoLoaded = false) {
        const btn = document.getElementById('btn-connect');
        if (!btn) return;

        if (connected) {
            // Hide the button when fully connected to keep UI clean
            btn.style.display = 'none';
        } else if (autoLoaded) {
            btn.style.display = 'inline-block';
            btn.innerHTML = `<ion-icon name="flash-outline" style="vertical-align: middle;"></ion-icon> Auto-Loaded`;
            btn.title = "Data loaded from local file. Click anywhere to authorize saving.";
            btn.classList.add('btn-primary');
            btn.classList.remove('btn-secondary');
            btn.style.backgroundColor = 'var(--primary-color)';
        } else if (permissionNeeded) {
            btn.style.display = 'inline-block';
            btn.innerHTML = `<ion-icon name="lock-open-outline" style="vertical-align: middle;"></ion-icon> Auth Needed`;
            btn.classList.remove('btn-secondary');
            btn.classList.add('btn-primary');
            btn.style.backgroundColor = 'var(--warning-color)';
        } else {
            btn.style.display = 'inline-block';
            btn.innerHTML = `<ion-icon name="folder-open-outline" style="vertical-align: middle;"></ion-icon> Connect Folder`;
            btn.classList.remove('btn-secondary');
            btn.classList.add('btn-primary');
            btn.style.backgroundColor = '';
        }
    },

    renderAll() {
        this.populateTypeDropdown();
        this.renderDashboard();
        this.renderInventory();
        this.renderLines();
        this.renderRequisitions();
        this.renderSettings();
    },

    renderDashboard() {
        const labels = store.getLabels();
        const reqs = store.getRequisitions();

        // Stats
        document.getElementById('stat-total-labels').textContent = labels.length;
        document.getElementById('stat-total-reqs').textContent = reqs.length;

        // Top Label
        if (reqs.length > 0) {
            const counts = reqs.reduce((acc, r) => {
                acc[r.labelName] = (acc[r.labelName] || 0) + 1;
                return acc;
            }, {});
            const top = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
            document.getElementById('stat-top-label').textContent = top;
            document.getElementById('stat-top-label').title = top;
        } else {
            document.getElementById('stat-top-label').textContent = '-';
        }

        // 3. Render Chart (Weekly Activity)
        this.renderChart(reqs);

        // 4. Calculate Net Balances by LINE + LABEL for Insights
        const balanceMap = {};
        reqs.forEach(r => {
            // Create composite key: "LineNo - LabelName"
            const key = `${r.lineNo || 'N/A'} - ${r.labelName}`;
            if (!balanceMap[key]) balanceMap[key] = { total: 0, lineNo: r.lineNo || 'N/A', labelName: r.labelName };
            // RECALCULATE balance in real-time to ensure correctness
            const actualBalance = (r.issuedQty || 0) - (r.requestedQty || 0);
            balanceMap[key].total += actualBalance;
        });

        // Top Dues (Negative Balances) - Sorted Ascending (Most negative first)
        const dues = Object.values(balanceMap)
            .filter(item => item.total < 0)
            .sort((a, b) => a.total - b.total)
            .slice(0, 5);

        // Top Advances (Positive Balances) - Sorted Descending (Highest first)
        const advances = Object.values(balanceMap)
            .filter(item => item.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);

        // Render Dues
        document.getElementById('dashboard-due-tbody').innerHTML = dues.length ? dues.map(item => `
            <tr>
                <td style="font-weight: 500;">${item.lineNo} - ${item.labelName}</td>
                <td style="text-align: right; color: var(--danger-color); font-weight: 700;">${formatNum(item.total)}</td>
            </tr>
        `).join('') : '<tr><td colspan="2" style="text-align:center; color: var(--text-muted);">No Shortages</td></tr>';

        // Render Advances
        document.getElementById('dashboard-advance-tbody').innerHTML = advances.length ? advances.map(item => `
            <tr>
                <td style="font-weight: 500;">${item.lineNo} - ${item.labelName}</td>
                <td style="text-align: right; color: var(--success-color); font-weight: 700;">+${formatNum(item.total)}</td>
            </tr>
        `).join('') : '<tr><td colspan="2" style="text-align:center; color: var(--text-muted);">No Excess</td></tr>';

        // NEW: Label Wise Total Issued
        const labelTotals = {};
        reqs.forEach(r => {
            if (!r.labelName) return;
            labelTotals[r.labelName] = (labelTotals[r.labelName] || 0) + (r.issuedQty || 0);
        });
        const grandTotalIssued = Object.values(labelTotals).reduce((a, b) => a + b, 0);

        const labelStats = Object.keys(labelTotals).map(name => ({
            name,
            total: labelTotals[name],
            pct: grandTotalIssued > 0 ? ((labelTotals[name] / grandTotalIssued) * 100).toFixed(1) : 0
        })).sort((a, b) => b.total - a.total);

        document.getElementById('dashboard-label-totals-tbody').innerHTML = labelStats.length ? labelStats.map(item => `
            <tr>
                <td style="font-weight: 500;">${item.name}</td>
                <td style="text-align: right; font-weight: 600;">${formatNum(item.total)}</td>
                 <td style="text-align: right; color: var(--text-muted);">${item.pct}%</td>
            </tr>
        `).join('') : '<tr><td colspan="3" style="text-align:center; color: var(--text-muted);">No Data</td></tr>';

        // 5. Recent Table
        const recent = reqs.slice(0, 5);
        document.getElementById('dashboard-recent-tbody').innerHTML = recent.map(r => `
            <tr>
                <td>${r.reqNo}</td>
                <td>${new Date(r.timestamp).toLocaleDateString()}</td>
                <td>${r.inputMan}</td>
                <td>${r.labelName}</td>
                <td>${formatNum(r.issuedQty)}</td>
                <td style="color: ${r.balance < 0 ? 'var(--danger-color)' : 'var(--success-color)'}; font-weight:600;">
                    ${formatNum(r.balance)}
                </td>
            </tr>
        `).join('');
    },

    renderChart(reqs) {
        const days = 7;
        const data = {};
        const labels = [];
        for (let i = days - 1; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = d.toLocaleDateString('en-US', { weekday: 'short' });
            data[key] = { count: 0, dateKey: d.toISOString().split('T')[0] };
            labels.push(key);
        }
        reqs.forEach(r => {
            if (!r.timestamp) return;
            const ds = r.timestamp.split('T')[0];
            const k = Object.keys(data).find(key => data[key].dateKey === ds);
            if (k) data[k].count++;
        });
        const max = Math.max(...Object.values(data).map(d => d.count), 5);
        document.getElementById('activity-chart').innerHTML = labels.map(day => {
            const pct = (data[day].count / max) * 100;
            return `
                <div class="bar-group">
                    <div class="bar-value">${data[day].count}</div>
                    <div class="bar" style="height: ${pct}%;"></div>
                    <div class="bar-label">${day}</div>
                </div>`;
        }).join('');
    },

    renderInventory() {
        const list = store.getLabels().filter(l => l.name.toLowerCase().includes(this.state.invSearch));
        document.getElementById('inventory-tbody').innerHTML = list.map(l => `
            <tr>
                <td>${l.name}</td>
                <td>${l.packetSize}</td>
                <td>${formatNum(l.stock)}</td>
                <td>
                    <button class="action-btn" onclick="UI.editLabel('${l.id}')"><ion-icon name="create-outline"></ion-icon></button>
                    <button class="action-btn delete" onclick="store.deleteLabel('${l.id}')"><ion-icon name="trash-outline"></ion-icon></button>
                </td>
            </tr>
        `).join('');
    },

    renderRequisitions() {
        const s = this.state.reqSearch;
        const list = store.getRequisitions().filter(r =>
            (r.reqNo || '').toLowerCase().includes(s) || (r.inputMan || '').toLowerCase().includes(s) ||
            (r.labelName || '').toLowerCase().includes(s) || (r.lineNo || '').toLowerCase().includes(s)
        );
        document.getElementById('requisitions-tbody').innerHTML = list.map(r => `
            <tr>
                <td>${r.reqNo}</td>
                <td>${r.lineNo || '-'}</td>
                <td>${r.inputMan}</td>
                <td>${r.labelName}</td>
                <td>${new Date(r.timestamp).toLocaleDateString()}</td>
                <td>${r.requestedQty}</td>
                <td>${r.issuedQty}</td>
                <td style="color: ${r.balance < 0 ? 'var(--danger-color)' : 'var(--success-color)'}">${r.balance}</td>
                <td>
                     <button class="action-btn delete" onclick="store.deleteRequisition('${r.id}')"><ion-icon name="trash-outline"></ion-icon></button>
                </td>
            </tr>
        `).join('');
    },

    renderSettings() {
        if (Auth.isAdmin()) {
            const tbody = document.getElementById('users-tbody');
            if (tbody) {
                tbody.innerHTML = store.getUsers().map(u => `
                    <tr>
                        <td>${u.username}</td>
                        <td>${u.name}</td>
                        <td><span style="padding: 2px 8px; border-radius: 4px; background: ${u.role === 'admin' ? 'var(--primary-color)' : '#9ca3af'}; color: #fff; font-size: 12px;">${u.role.toUpperCase()}</span></td>
                        <td>
                            <button class="action-btn" title="Edit" onclick="UI.openUserModal('${u.username}')"><ion-icon name="create-outline"></ion-icon></button>
                            <button class="action-btn" title="Reset PW" onclick="UI.resetUserPassword('${u.username}')"><ion-icon name="key-outline"></ion-icon></button>
                            ${u.username !== 'admin' ? `<button class="action-btn delete" onclick="UI.deleteUser('${u.username}')"><ion-icon name="trash-outline"></ion-icon></button>` : ''}
                        </td>
                    </tr>`).join('');
            }

            // Backup Section Rendering
            const btnBackupNow = document.getElementById('btn-backup-now');
            const historyContainer = document.getElementById('backup-history-container');
            const historyTbody = document.getElementById('backup-history-tbody');
            const timesContainer = document.getElementById('backup-times-container');
            const statusDot = document.getElementById('backup-status-dot');
            const statusText = document.getElementById('backup-status-text');

            if (store.backupHandle) {
                statusDot.style.backgroundColor = 'var(--success-color)';
                statusText.textContent = store.backupHandle.name;
                btnBackupNow.disabled = false;
                historyContainer.style.display = 'block';
            } else if (store.dirHandle) {
                statusDot.style.backgroundColor = 'var(--warning-color)';
                statusText.textContent = 'Backup file missing in folder';
                btnBackupNow.disabled = true;
                historyContainer.style.display = 'none';
            } else {
                statusDot.style.backgroundColor = 'var(--danger-color)';
                statusText.textContent = 'Not Configured';
                btnBackupNow.disabled = true;
                historyContainer.style.display = 'none';
            }

            // Render Scheduled Times
            const settings = store.getSettings();
            const bTimes = settings.backupTimes || ['10:00', '18:00'];
            timesContainer.innerHTML = bTimes.map(t => `
                <div class="time-tag" style="background: var(--bg-secondary); border: 1px solid var(--border-color); padding: 4px 8px; border-radius: 4px; display: flex; align-items: center; gap: 6px; font-size: 0.8rem;">
                    <span>${formatTime(t)}</span>
                    <ion-icon name="close-outline" style="cursor: pointer; color: var(--danger-color);" onclick="UI.removeBackupTime('${t}')"></ion-icon>
                </div>
            `).join('') || '<span style="color: var(--text-muted); font-size: 0.8rem;">No times scheduled</span>';

            if (store.backupHandle) {
                store.getBackupHistory().then(history => {
                    if (history.length === 0) {
                        historyTbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color: var(--text-muted);">No backups yet</td></tr>';
                    } else {
                        historyTbody.innerHTML = history.map(h => `
                            <tr>
                                <td>${new Date(h.timestamp).toLocaleString('en-US', { hour12: true, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
                                <td style="text-align: right;">
                                    <button class="btn btn-secondary" style="padding: 2px 8px; font-size: 11px; margin-top:0;" 
                                            onclick="store.restoreFromHistory('${h.timestamp}')">Restore</button>
                                    <button class="btn btn-secondary delete" style="padding: 2px 8px; font-size: 11px; margin-top:0; color: var(--danger-color); border-color: var(--danger-color);" 
                                            onclick="store.deleteBackupFromHistory('${h.timestamp}')">
                                        <ion-icon name="trash-outline"></ion-icon>
                                    </button>
                                </td>
                            </tr>
                        `).join('');
                    }
                });
            }
        }
    },

    openUserModal(username = null) {
        const modal = document.getElementById('user-modal');
        const form = document.getElementById('user-form');
        form.reset();
        document.getElementById('edit-user-origin-name').value = '';
        if (username) {
            const user = store.getUsers().find(u => u.username === username);
            if (!user) return;
            document.getElementById('user-modal-title').textContent = 'Edit User';
            document.getElementById('user-username').value = user.username;
            document.getElementById('user-username').readOnly = true;
            document.getElementById('user-disp-name').value = user.name;
            document.getElementById('user-role').value = user.role;
            document.getElementById('user-pass-group').style.display = 'none';
            document.getElementById('user-password').required = false;
        } else {
            document.getElementById('user-modal-title').textContent = 'Add User';
            document.getElementById('user-username').readOnly = false;
            document.getElementById('user-pass-group').style.display = 'block';
            document.getElementById('user-password').required = true;
        }
        modal.classList.add('open');
    },

    async handleUserSubmit(e) {
        e.preventDefault();
        const isEdit = document.getElementById('user-username').readOnly;
        const username = document.getElementById('user-username').value;
        const name = document.getElementById('user-disp-name').value;
        const role = document.getElementById('user-role').value;
        if (isEdit) {
            await store.updateUser({ username, name, role });
        } else {
            const password = document.getElementById('user-password').value;
            if (await store.addUser({ username, name, role, password })) { }
        }
        document.getElementById('user-modal').classList.remove('open');
        this.renderSettings();
    },
    async deleteUser(username) {
        if (await store.deleteUser(username)) this.renderSettings();
    },
    async resetUserPassword(username) {
        const newPass = prompt(`Enter new password for ${username}:`);
        if (newPass) {
            await store.updateUser({ username, password: newPass });
            alert('Password updated!');
        }
    },

    initAutoBackup() {
        this.lastBackupTimestamp = ''; // Format: "YYYY-MM-DD HH:mm"
        setInterval(async () => {
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const timeStr = now.toTimeString().split(' ')[0].substring(0, 5); // "HH:mm"
            const currentTS = `${dateStr} ${timeStr}`;

            const settings = store.getSettings();
            const scheduledTimes = settings.backupTimes || [];

            if (scheduledTimes.includes(timeStr) && this.lastBackupTimestamp !== currentTS) {
                if (store.backupHandle) {
                    console.log(`Auto Backup Triggered at ${timeStr}`);
                    const success = await store.performBackup();
                    if (success) {
                        this.lastBackupTimestamp = currentTS;
                        console.log('Auto Backup Successful');
                        this.renderSettings();
                    }
                }
            }
        }, 30000); // Check every 30 seconds for better precision
    },

    removeBackupTime(time) {
        const settings = store.getSettings();
        settings.backupTimes = settings.backupTimes.filter(t => t !== time);
        store.saveSettings({ backupTimes: settings.backupTimes });
        UI.renderSettings();
    },
    populateTypeDropdown() {
        const select = document.getElementById('req-label-type');
        const val = select.value;
        select.innerHTML = '<option value="">Select Label...</option>' +
            store.getLabels().map(l => `<option value="${l.id}">${l.name}</option>`).join('');
        select.value = val;
    },
    editLabel(id) {
        const label = store.getLabelById(id);
        if (!label) return;
        document.getElementById('edit-label-id').value = label.id;
        document.getElementById('new-label-name').value = label.name;
        document.getElementById('new-label-packet').value = label.packetSize;
        document.getElementById('new-label-stock').value = label.stock;
        document.getElementById('btn-save-label').textContent = 'Update Label';
        document.getElementById('btn-cancel-edit-label').style.display = 'block';
    },

    renderLines() {
        const list = store.getLines();
        document.getElementById('lines-tbody').innerHTML = list.map(l => `
            <tr>
                <td>${l.name}</td>
                <td>${l.inputMan}</td>
                <td>${l.phone || '-'}</td>
                <td>${l.idNo || '-'}</td>
                <td>${l.location || '-'}</td>
                <td>
                    <div style="display: flex; flex-direction: column; gap: 4px;">
                        ${(l.social || []).map(s => {
            const displayVal = (s.platform === 'WhatsApp' || s.platform === 'Telegram') ? `${s.countryCode || ''} ${s.value}` : s.value;
            return `
                                <a href="${this.getSocialUrl(s.platform, s.value, s.countryCode)}" target="_blank" 
                                   style="font-size: 0.8rem; display: flex; align-items: center; gap: 4px; color: var(--primary-color); text-decoration: none;">
                                    <ion-icon name="${this.getSocialIcon(s.platform)}"></ion-icon>
                                    <span>${displayVal}</span>
                                </a>
                            `;
        }).join('') || '-'}
                    </div>
                </td>
                <td>
                    <button class="action-btn" onclick="UI.editLine('${l.id}')"><ion-icon name="create-outline"></ion-icon></button>
                    <button class="action-btn delete" onclick="store.deleteLine('${l.id}')"><ion-icon name="trash-outline"></ion-icon></button>
                </td>
            </tr>
        `).join('');
        this.populateLineDropdown(); // Update the dropdown whenever we render also
    },

    getSocialIcon(platform) {
        switch (platform) {
            case 'WhatsApp': return 'logo-whatsapp';
            case 'Facebook': return 'logo-facebook';
            case 'Instagram': return 'logo-instagram';
            case 'Messenger': return 'chatbubble-ellipses-outline';
            case 'Telegram': return 'paper-plane-outline';
            default: return 'link-outline';
        }
    },

    getSocialUrl(platform, value, countryCode = '') {
        if (!value) return '#';
        const cleanVal = value.replace(/\s+/g, '');
        const cleanCC = (countryCode || '').replace(/\s+/g, '').replace('+', '');

        switch (platform) {
            case 'WhatsApp':
                // Combine CC and value, ensure no plus for URL
                return `https://wa.me/${cleanCC}${cleanVal}`;
            case 'Facebook':
                return `https://facebook.com/${cleanVal}`;
            case 'Instagram':
                return `https://instagram.com/${cleanVal}`;
            case 'Messenger':
                return `https://m.me/${cleanVal}`;
            case 'Telegram':
                return `https://t.me/${cleanVal}`;
            default:
                return value.startsWith('http') ? value : `https://${value}`;
        }
    },

    editLine(id) {
        const line = store.getLineById(id);
        if (!line) return;
        document.getElementById('edit-line-id').value = line.id;
        document.getElementById('new-line-name').value = line.name;
        document.getElementById('new-line-man').value = line.inputMan;
        document.getElementById('new-line-phone').value = line.phone || '';
        document.getElementById('new-line-idno').value = line.idNo || '';
        document.getElementById('new-line-loc').value = line.location || '';

        // Clear and repopulate social media fields
        const container = document.getElementById('social-media-container');
        container.querySelectorAll('.social-field-row').forEach(r => r.remove());
        (line.social || []).forEach(s => this.addSocialField(s.platform, s.value, s.countryCode));

        document.getElementById('btn-save-line').textContent = 'Update Line';
        document.getElementById('btn-cancel-edit-line').style.display = 'block';
    },

    populateLineDropdown() {
        const select = document.getElementById('req-line');
        const currentVal = select.value;
        const lines = store.getLines();
        const opts = lines.map(l => `<option value="${l.name}">${l.name}</option>`).join('');
        select.innerHTML = '<option value="">Select Line...</option>' + opts;
        select.value = currentVal; // Restore selection if valid
    },

    exportRequisitionsCSV() {
        const reqs = store.getRequisitions();
        if (reqs.length === 0) {
            alert('No data to export.');
            return;
        }
        const headers = ['Req No', 'Line No', 'Input Man', 'Label', 'Date', 'Requested', 'Issued', 'Balance'];
        let csv = headers.join(',') + '\n';
        reqs.forEach(r => {
            const row = [
                r.reqNo,
                r.lineNo || '',
                r.inputMan,
                r.labelName,
                new Date(r.timestamp).toLocaleDateString(),
                r.requestedQty,
                r.issuedQty,
                r.balance
            ].map(val => `"${val}"`); // Quote values to handle commas
            csv += row.join(',') + '\n';
        });

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Requisitions_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
    }
};

window.UI = UI;
window.store = store;
document.addEventListener('DOMContentLoaded', () => UI.init());
