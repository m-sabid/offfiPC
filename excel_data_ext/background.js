// Service Worker for Manifest V3
// Minimal background service worker

chrome.runtime.onInstalled.addListener(() => {
    console.log('✓ Garment Store Order Manager Extension installed');
    
    // Initialize storage
    chrome.storage.local.get(['idCounter', 'lastDate', 'orders', 'darkMode'], (items) => {
        if (!items.idCounter) {
            chrome.storage.local.set({
                idCounter: 1,
                lastDate: getCurrentDate(),
                orders: [],
                darkMode: false
            });
        }
    });
});

// Listen for messages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'generateAndCopyID') {
        // Generate next ID
        chrome.storage.local.get(['idCounter', 'lastDate'], (items) => {
            let counter = items.idCounter || 1;
            const today = getCurrentDate();
            let lastDate = items.lastDate || today;
            
            if (today !== lastDate) {
                counter = 1;
                lastDate = today;
            }
            
            const paddedCounter = String(counter).padStart(4, '0');
            const id = `ACL-${today}-${paddedCounter}`;
            
            // Save updated counter
            chrome.storage.local.set({
                idCounter: counter + 1,
                lastDate: lastDate
            });
            
            sendResponse({ id: id, success: true });
        });
        return true;
    } else if (request.action === 'resetIDCounter') {
        const today = getCurrentDate();
        chrome.storage.local.set({
            idCounter: 1,
            lastDate: today
        });
        const newID = `ACL-${today}-0001`;
        sendResponse({ id: newID, success: true });
        return true;
    }
    return false;
});

function getCurrentDate() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
}
