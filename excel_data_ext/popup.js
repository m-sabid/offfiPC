// ============================================
// GARMENT STORE ORDER MANAGER - POPUP SCRIPT
// ============================================

console.log('✓ popup.js loaded');

// ============================================
// DARK MODE MANAGER
// ============================================

class ThemeManager {
    constructor() {
        this.loadTheme();
    }

    loadTheme() {
        chrome.storage.local.get(['darkMode'], (items) => {
            if (items.darkMode) {
                document.body.classList.add('dark-mode');
                this.updateToggleButton();
            }
        });
    }

    toggleTheme() {
        document.body.classList.toggle('dark-mode');
        const isDark = document.body.classList.contains('dark-mode');
        chrome.storage.local.set({ darkMode: isDark });
        this.updateToggleButton();
    }

    updateToggleButton() {
        const btn = document.getElementById('themeToggle');
        if (btn) {
            btn.textContent = document.body.classList.contains('dark-mode') ? '☀️' : '🌙';
        }
    }
}

// ============================================
// SEQUENTIAL ID GENERATOR
// ============================================

class IDGenerator {
    constructor() {
        this.counter = 1;
        this.lastDate = this.getTodayDate();
        this.recentIds = [];
        this.loadFromStorage();
    }

    loadFromStorage() {
        chrome.storage.local.get(['idCounter', 'lastDate', 'recentIds'], (items) => {
            this.counter = items.idCounter || 1;
            this.lastDate = items.lastDate || this.getTodayDate();
            this.recentIds = Array.isArray(items.recentIds) ? items.recentIds : [];
            this.updateDisplay();
            this.updateRecentIds();
        });
    }

    getTodayDate() {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        return `${dd}/${mm}/${yy}`;
    }

    generateID() {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        const hh = String(now.getHours()).padStart(2, '0');
        const min = String(now.getMinutes()).padStart(2, '0');
        
        return `ACL-${dd}${mm}${yy}-${hh}${min}`;
    }

    copyAndNext() {
        const currentID = this.generateID();
        navigator.clipboard.writeText(currentID).then(() => {
            showSuccessMessage('ID copied to clipboard!');
            this.addRecentId(currentID);
            this.counter++;
            chrome.storage.local.set({
                idCounter: this.counter,
                lastDate: this.lastDate,
                recentIds: this.recentIds
            });
            this.updateDisplay();
            this.updateRecentIds();
        }).catch(err => console.error('Failed to copy:', err));
    }

    addRecentId(id) {
        if (!id) return;
        const existingIndex = this.recentIds.indexOf(id);
        if (existingIndex !== -1) {
            this.recentIds.splice(existingIndex, 1);
        }
        this.recentIds.unshift(id);
        if (this.recentIds.length > 8) {
            this.recentIds.length = 8;
        }
    }

    clearRecentIds() {
        this.recentIds = [];
        chrome.storage.local.set({ recentIds: this.recentIds });
        this.updateRecentIds();
        showSuccessMessage('Recent IDs cleared');
    }

    copyRecentId(id) {
        if (!id) return;
        navigator.clipboard.writeText(id).then(() => {
            showSuccessMessage('Recent ID copied!');
            this.addRecentId(id);
            chrome.storage.local.set({ recentIds: this.recentIds });
            this.updateRecentIds();
        }).catch(() => showSuccessMessage('❌ Failed to copy'));
    }

    updateRecentIds() {
        const listContainer = document.getElementById('recentIdsList');
        if (!listContainer) return;

        if (this.recentIds.length === 0) {
            listContainer.innerHTML = `
                <div class="recent-id-item">
                    <div class="recent-id-text">No recent IDs yet.</div>
                </div>
            `;
            return;
        }

        listContainer.innerHTML = this.recentIds.map((id, index) => `
            <div class="recent-id-item">
                <div class="recent-id-text">${id}</div>
                <button class="recent-copy-btn" data-recent-index="${index}" title="Copy recent ID">Copy</button>
            </div>
        `).join('');

        document.querySelectorAll('.recent-copy-btn').forEach(btn => {
            btn.addEventListener('click', (event) => {
                const index = parseInt(event.currentTarget.dataset.recentIndex, 10);
                const id = this.recentIds[index];
                this.copyRecentId(id);
            });
        });
    }

    reset() {
        if (confirm('Are you sure you want to reset the ID counter?')) {
            this.counter = 1;
            this.lastDate = this.getTodayDate();
            chrome.storage.local.set({
                idCounter: this.counter,
                lastDate: this.lastDate
            });
            this.updateDisplay();
            showSuccessMessage('ID counter reset!');
        }
    }

    updateDisplay() {
        const display = document.getElementById('idDisplay');
        if (display) {
            display.textContent = this.generateID();
        }
    }
}

// ============================================
// EXCEL ORDER MANAGER
// ============================================

class OrderManager {
    constructor() {
        this.orders = [];
        this.searchTerm = '';
        this.historyCurrentPage = 1;
        this.historyItemsPerPage = 5;
        this.loadFromStorage();
    }

    loadFromStorage() {
        chrome.storage.local.get(['orders'], (items) => {
            this.orders = items.orders || [];
            this.renderOrders();
        });
    }

    saveToStorage() {
        chrome.storage.local.set({ orders: this.orders });
    }

    importExcel(file) {
        if (typeof SimpleExcelParser === 'undefined') {
            showSuccessMessage('❌ Parser not ready. Please refresh.');
            return;
        }

        SimpleExcelParser.parseFile(file)
            .then((jsonData) => {
                if (jsonData.length === 0) {
                    showSuccessMessage('❌ No data found in file.');
                    return;
                }

                const findHeaderValue = (row, headerName) => {
                    for (let key in row) {
                        if (key.trim().toUpperCase() === headerName.trim().toUpperCase()) {
                            return row[key] || '';
                        }
                    }
                    return '';
                };

                // Create a set of existing order keys for fast lookup
                const existingKeys = new Set(this.orders.map(o => this.getOrderKey(o)));
                
                // Get highest current ID
                let maxId = -1;
                this.orders.forEach(o => { if (o.id > maxId) maxId = o.id; });

                const newOrders = [];
                let skipCount = 0;

                jsonData.forEach((row) => {
                    const actionValue = findHeaderValue(row, 'ACTION').trim().toUpperCase();
                    const tempOrder = {
                        date: findHeaderValue(row, 'DATE'),
                        challanNo: findHeaderValue(row, 'CHALLAN NO'),
                        gatePassNo: findHeaderValue(row, 'GATE PASS NO'),
                        buyer: findHeaderValue(row, 'BUYER'),
                        orderNo: findHeaderValue(row, 'ORDER NO'),
                        style: findHeaderValue(row, 'STYLE'),
                        item: findHeaderValue(row, 'ITEM'),
                        colour: findHeaderValue(row, 'COLOUR'),
                        orderQty: findHeaderValue(row, 'ORDER QTY'),
                        gmtsShipQty: findHeaderValue(row, 'GMTS SHIP. QTY'),
                        action: actionValue === 'DONE' ? 'DONE' : 'NOT DONE YET',
                        completedAt: findHeaderValue(row, 'COMPLETED AT') || null
                    };

                    const key = this.getOrderKey(tempOrder);
                    if (!existingKeys.has(key)) {
                        tempOrder.id = ++maxId;
                        newOrders.push(tempOrder);
                        existingKeys.add(key); // Prevent duplicates within the same import file
                    } else {
                        skipCount++;
                    }
                });

                if (newOrders.length === 0) {
                    showSuccessMessage(skipCount > 0 ? `ℹ All ${skipCount} items were duplicates.` : '❌ No new orders found.');
                    return;
                }

                this.orders = this.orders.concat(newOrders);
                this.saveToStorage();
                this.renderOrders();
                
                let msg = `✓ Imported ${newOrders.length} orders.`;
                if (skipCount > 0) msg += ` (${skipCount} duplicates ignored)`;
                showSuccessMessage(msg);
            })
            .catch((error) => {
                console.error(error);
                showSuccessMessage(`❌ Import failed: ${error.message}`);
            });
    }

    getOrderKey(o) {
        return [
            o.date, o.challanNo, o.gatePassNo, o.buyer, o.orderNo, 
            o.style, o.item, o.colour, o.orderQty, o.gmtsShipQty, 
            o.action, o.completedAt
        ].map(v => String(v || '').trim().toUpperCase()).join('|');
    }

    updateOrderStatus(orderId, isDone, issueId = null) {
        const order = this.orders.find(o => o.id === orderId);
        if (order) {
            order.action = isDone ? 'DONE' : 'NOT DONE YET';
            if (isDone) {
                const now = new Date();
                order.completedAt = now.toLocaleString();
                order.issueId = issueId || '';  // Store the issue ID
            } else {
                order.completedAt = null;
                order.issueId = null;  // Clear issue ID if unchecking
            }
            this.saveToStorage();
            this.renderOrders();
        }
    }

    setSearchTerm(term) {
        this.searchTerm = term.trim().toLowerCase();
        this.renderOrders();
    }

    markSearchedOrderDone() {
        if (!this.searchTerm) return;

        // Find exactly matching orderNo in pending
        const pending = this.orders.filter(o => o.action !== 'DONE');
        const match = pending.find(o => o.orderNo && o.orderNo.toLowerCase() === this.searchTerm);

        if (match) {
            // Ask for issue ID
            const issueId = prompt('📋 Enter Issue ID:', '');
            if (issueId !== null) {
                this.updateOrderStatus(match.id, true, issueId);
                showSuccessMessage(`✓ Order ${match.orderNo} marked as Done!`);
            }
            return true;
        }
        return false;
    }

    renderOrders() {
        try {
            // Update stats
            this.updateStats();

            // Filter Search Pending
            let pendingOrders = this.orders.filter(o => o.action !== 'DONE');
            if (this.searchTerm) {
                pendingOrders = pendingOrders.filter(o =>
                    (o.orderNo && o.orderNo.toLowerCase().includes(this.searchTerm)) ||
                    (o.buyer && o.buyer.toLowerCase().includes(this.searchTerm)) ||
                    (o.item && o.item.toLowerCase().includes(this.searchTerm))
                );
            }

            // Sort by queue order and show the primary task plus next 5 in queue
            pendingOrders.sort((a, b) => a.id - b.id);
            const primaryTask = pendingOrders.length > 0 ? pendingOrders[0] : null;
            const pendingQueue = pendingOrders.slice(1, 6);

            // History - Get ALL done orders
            const allDoneOrders = this.orders.filter(o => o.action === 'DONE').reverse();

            // Calculate pagination for history
            const totalPages = Math.ceil(allDoneOrders.length / this.historyItemsPerPage);
            if (this.historyCurrentPage > totalPages && totalPages > 0) {
                this.historyCurrentPage = totalPages;
            }

            const startIdx = (this.historyCurrentPage - 1) * this.historyItemsPerPage;
            const endIdx = startIdx + this.historyItemsPerPage;
            const displayedHistory = allDoneOrders.slice(startIdx, endIdx);

            const primaryContainer = document.getElementById('primaryTaskContainer');
            if (primaryContainer) {
                if (primaryTask) {
                    primaryContainer.innerHTML = this.renderPrimaryTask(primaryTask);
                } else {
                    primaryContainer.innerHTML = `
                        <div class="card-title">🎯 Primary Task</div>
                        <div class="empty-state">
                            <div class="empty-icon">📂</div>
                            <div class="empty-text">${this.searchTerm ? 'No matches found' : 'No pending orders'}</div>
                        </div>
                    `;
                }
            }

            const queueContainer = document.getElementById('pendingQueueContainer');
            if (queueContainer) {
                if (pendingQueue.length === 0) {
                    queueContainer.innerHTML = `
                        <div class="empty-state" style="padding: 15px;">
                            <div class="empty-text">${this.searchTerm ? 'No matches found' : 'No more queued orders'}</div>
                        </div>
                    `;
                } else {
                    queueContainer.innerHTML = this.renderOrderRows(pendingQueue, false, true);
                }
            }

            const historyContainer = document.getElementById('historyOrdersContainer');
            if (historyContainer) {
                if (allDoneOrders.length === 0) {
                    historyContainer.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-icon">✨</div>
                            <div class="empty-text">History is clear</div>
                        </div>
                    `;
                } else {
                    const paginationHTML = this.renderPagination(this.historyCurrentPage, totalPages);
                    const ordersHTML = this.renderOrderRows(displayedHistory, true);
                    historyContainer.innerHTML = ordersHTML + paginationHTML;
                }
            }

            this.attachOrderEventListeners();
            this.attachPaginationListeners();
        } catch (error) {
            console.error('[Render] Error:', error);
        }
    }

    updateStats() {
        const total = this.orders.length;
        const pending = this.orders.filter(o => o.action !== 'DONE').length;
        const completed = this.orders.filter(o => o.action === 'DONE').length;

        const statTotal = document.getElementById('statTotal');
        const statPending = document.getElementById('statPending');
        const statCompleted = document.getElementById('statCompleted');

        if (statTotal) statTotal.textContent = total;
        if (statPending) statPending.textContent = pending;
        if (statCompleted) statCompleted.textContent = completed;
    }

    renderOrderRows(orders, isHistory, isCompact = false) {
        return orders.map(order => `
            <div class="order-row ${isHistory ? 'done' : 'pending'} ${isCompact ? 'compact' : ''}">
                <div class="order-info">
                    <div class="order-id">
                        Order: <strong>${order.orderNo || 'N/A'}</strong>
                        <span class="code">${order.buyer || 'Unknown'}</span>
                    </div>
                    <div class="order-details">
                        <strong>Item:</strong> ${order.item || 'N/A'} | <strong>Style:</strong> ${order.style || 'N/A'} | <strong>Color:</strong> ${order.colour || 'N/A'}
                    </div>
                    <div class="order-details" style="margin-top: 4px; font-weight: 600;">
                        Qty: ${order.orderQty || '-'} / ${order.gmtsShipQty || '-'}
                    </div>
                    ${order.issueId ? `<div class="order-details" style="margin-top: 6px; font-weight: 600; color: #4f46e5; padding: 4px; background: #f0f4ff; border-radius: 4px; display: inline-block;">📋 Issue ID: ${order.issueId}</div>` : ''}
                    ${isHistory && order.completedAt ? `
                    <div class="done-time">
                        <span class="badge history">✓ DONE</span>
                        <span style="color: var(--text-muted); font-size: 11px;">Completed: ${order.completedAt}</span>
                    </div>` : ''}
                </div>
                
                <div style="display: flex; align-items: center; gap: 8px;">
                    <button class="row-action-btn copy-btn" data-order-no="${order.orderNo}" title="Copy Order No">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                    ${!isHistory ? `
                    <label class="checkbox-wrapper" title="Mark as Done">
                        <input type="checkbox" class="order-checkbox" data-order-id="${order.id}">
                        <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    </label>
                    ` : `
                    <label class="checkbox-wrapper" title="Move back to Pending">
                        <input type="checkbox" class="order-checkbox" checked data-order-id="${order.id}">
                        <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    </label>
                    `}
                </div>
            </div>
        `).join('');
    }

    renderPrimaryTask(order) {
        return `
            <div class="card-title">🎯 Primary Task</div>
            <div class="order-row pending" style="border: none; padding: 0;">
                <div class="order-info">
                    <div class="order-id">
                        Order: <strong>${order.orderNo || 'N/A'}</strong>
                        <span class="code">${order.buyer || 'Unknown'}</span>
                    </div>
                    <div class="order-details">
                        <strong>Item:</strong> ${order.item || 'N/A'} | <strong>Style:</strong> ${order.style || 'N/A'} | <strong>Color:</strong> ${order.colour || 'N/A'}
                    </div>
                    <div class="order-details" style="margin-top: 4px; font-weight: 600;">
                        Qty: ${order.orderQty || '-'} / ${order.gmtsShipQty || '-'}
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <button class="row-action-btn copy-btn" data-order-no="${order.orderNo}" title="Copy Order No">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    </button>
                    <label class="checkbox-wrapper" title="Mark as Done">
                        <input type="checkbox" class="order-checkbox" data-order-id="${order.id}">
                        <svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    </label>
                </div>
            </div>
        `;
    }

    attachOrderEventListeners() {
        document.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.copyOrderNo(e.currentTarget));
        });

        document.querySelectorAll('.order-checkbox').forEach(cb => {
            cb.addEventListener('change', (e) => {
                const orderId = parseInt(e.currentTarget.dataset.orderId);
                const isChecking = e.currentTarget.checked;

                if (isChecking) {
                    // Ask for Issue ID before marking as done
                    const issueId = prompt('📋 Enter Issue ID:');
                    if (issueId !== null && issueId.trim() !== '') {
                        this.updateOrderStatus(orderId, true, issueId.trim());
                    } else if (issueId === '') {
                        // User clicked OK with empty string
                        showSuccessMessage('⚠ Issue ID cannot be empty');
                        e.currentTarget.checked = false;  // Uncheck if they cancel
                    } else {
                        // User clicked Cancel
                        e.currentTarget.checked = false;
                    }
                } else {
                    // Unchecking - just mark as not done
                    this.updateOrderStatus(orderId, false);
                }
            });
        });
    }

    attachPaginationListeners() {
        const prevBtn = document.getElementById('historyPrevBtn');
        const nextBtn = document.getElementById('historyNextBtn');
        const pageInputs = document.querySelectorAll('.history-page-btn');

        if (prevBtn) {
            prevBtn.addEventListener('click', () => {
                if (this.historyCurrentPage > 1) {
                    this.historyCurrentPage--;
                    this.renderOrders();
                }
            });
        }

        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                const totalPages = Math.ceil(this.orders.filter(o => o.action === 'DONE').length / this.historyItemsPerPage);
                if (this.historyCurrentPage < totalPages) {
                    this.historyCurrentPage++;
                    this.renderOrders();
                }
            });
        }

        pageInputs.forEach(btn => {
            btn.addEventListener('click', () => {
                const pageNum = parseInt(btn.dataset.page);
                this.historyCurrentPage = pageNum;
                this.renderOrders();
            });
        });
    }

    renderPagination(currentPage, totalPages) {
        if (totalPages <= 1) return ''; // No pagination needed

        let paginationHTML = `
            <div class="pagination-container">
                <button id="historyPrevBtn" class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''}>
                    ← Prev
                </button>
                <div class="pagination-info">
                    Page <strong>${currentPage}</strong> of <strong>${totalPages}</strong>
                    <span class="total-items">(${this.orders.filter(o => o.action === 'DONE').length} total)</span>
                </div>
                <button id="historyNextBtn" class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''}>
                    Next →
                </button>
            </div>
        `;

        // Add page number buttons if not too many pages
        if (totalPages <= 5) {
            paginationHTML += '<div class="pagination-pages">';
            for (let i = 1; i <= totalPages; i++) {
                paginationHTML += `<button class="history-page-btn ${i === currentPage ? 'active' : ''}" data-page="${i}">${i}</button>`;
            }
            paginationHTML += '</div>';
        }

        return paginationHTML;
    }

    copyOrderNo(target) {
        const orderNo = target.dataset.orderNo;
        if (!orderNo) return;

        navigator.clipboard.writeText(orderNo).then(() => {
            showSuccessMessage('Order No. copied!');
            target.style.color = 'var(--success)';
            setTimeout(() => { target.style.color = ''; }, 2000);
        }).catch(err => showSuccessMessage('❌ Failed to copy'));
    }

    exportExcel() {
        if (this.orders.length === 0) {
            showSuccessMessage('No orders to export');
            return;
        }

        try {
            // Sheet 1: Orders (Standard format)
            const exportData = this.orders.map(o => ({
                'DATE': o.date,
                'CHALLAN NO': o.challanNo,
                'GATE PASS NO': o.gatePassNo,
                'BUYER': o.buyer,
                'ORDER NO': o.orderNo,
                'STYLE': o.style,
                'ITEM': o.item,
                'COLOUR': o.colour,
                'ORDER QTY': o.orderQty,
                'GMTS SHIP. QTY': o.gmtsShipQty,
                'ACTION': o.action,
                'COMPLETED AT': o.completedAt || ''
            }));

            // Sheet 2: DETAILS (Detailed format including Issue ID)
            const detailsData = this.orders.map(o => ({
                'ISSUE ID': o.issueId || '',
                'DATE': o.date,
                'CHALLAN NO': o.challanNo,
                'GATE PASS NO': o.gatePassNo,
                'BUYER': o.buyer,
                'ORDER NO': o.orderNo,
                'STYLE': o.style,
                'ITEM': o.item,
                'COLOUR': o.colour,
                'ORDER QTY': o.orderQty,
                'GMTS SHIP. QTY': o.gmtsShipQty,
                'ACTION': o.action,
                'COMPLETED AT': o.completedAt || ''
            }));

            const wb = XLSX.utils.book_new();
            
            const ws = XLSX.utils.json_to_sheet(exportData);
            XLSX.utils.book_append_sheet(wb, ws, 'Orders');

            const wsDetails = XLSX.utils.json_to_sheet(detailsData);
            XLSX.utils.book_append_sheet(wb, wsDetails, 'DETAILS');

            // Using Blob approach for better Chrome Extension compatibility
            const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            
            const now = new Date();
            const dateStr = `${now.getDate()}_${now.getMonth() + 1}_${now.getFullYear()}`;
            const fileName = `Orders_${dateStr}.xlsx`;

            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            }, 100);

            showSuccessMessage('✓ Excel file exported successfully!');
        } catch (error) {
            console.error('Export error:', error);
            showSuccessMessage('❌ Export failed: ' + error.message);
        }
    }
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

function showSuccessMessage(message) {
    const msgElement = document.getElementById('successMessage');
    if (msgElement) {
        msgElement.textContent = message;
        msgElement.classList.add('show');
        setTimeout(() => msgElement.classList.remove('show'), 3000);
    }
}

// ============================================
// INITIALIZATION
// ============================================

let themeManager;
let idGenerator;
let orderManager;

document.addEventListener('DOMContentLoaded', () => {
    themeManager = new ThemeManager();
    idGenerator = new IDGenerator();
    orderManager = new OrderManager();
    setupEventListeners();
});

function setupEventListeners() {
    // Theme Toggle
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => themeManager.toggleTheme());
    }

    document.getElementById('copyNextBtn').addEventListener('click', () => idGenerator.copyAndNext());
    document.getElementById('resetIdBtn').addEventListener('click', () => idGenerator.reset());
    const clearBtn = document.getElementById('clearRecentIdsBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => idGenerator.clearRecentIds());
    }

    document.getElementById('importBtn').addEventListener('click', () => document.getElementById('fileInput').click());
    document.getElementById('fileInput').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            orderManager.importExcel(file);
            e.target.value = '';
        }
    });

    document.getElementById('exportBtn').addEventListener('click', () => orderManager.exportExcel());

    // Search / Scan Input functionality
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            orderManager.setSearchTerm(e.target.value);
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const marked = orderManager.markSearchedOrderDone();
                if (marked) {
                    searchInput.value = '';
                    orderManager.setSearchTerm('');
                } else if (searchInput.value.trim() !== '') {
                    showSuccessMessage('❌ Exact Order No not found in Pending.');
                }
            }
        });
    }

    // Tabs
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
            const content = document.getElementById(btn.dataset.tab + 'Tab');
            if (content) content.classList.add('active');
        });
    });

    // Full Reset
    const resetBtn = document.getElementById('fullResetBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('⚠️ WARNING: This will permanently delete ALL orders, IDs, and history. Are you sure you want to reset the entire application?')) {
                chrome.storage.local.clear(() => {
                    window.location.reload();
                });
            }
        });
    }
}
