# Quick Start Guide

## ⚡ Installation

### Step 1: Open Extensions Page
- Open **Microsoft Edge**
- Type in address bar: `edge://extensions/`
- Or use menu: ⋯ > Extensions > Manage extensions

### Step 2: Enable Developer Mode
- Toggle **Developer mode** (bottom-left corner)

### Step 3: Load Extension
- Click **Load unpacked**
- Navigate to: `e:\Hasibul\excel_data_ext`
- Click **Select Folder**

### Step 4: Verify Installation
- Extension appears in your Edge toolbar
- Click icon to open the dashboard

---

## 🎯 Quick Testing

### Test ID Generator
1. Open the extension popup
2. Click **"Copy & Next"** button
3. Paste in any text editor to verify copy worked
4. Click again to see counter increment
5. Click **"Reset"** to return counter to 0001

### Test Excel Import
1. Create a test Excel file with these columns:
   ```
   DATE | CHALLAN NO | GATE PASS NO | BUYER | ORDER NO | STYLE | ITEM | COLOUR | ORDER QTY | GMTS SHIP. QTY
   ```

2. Add sample data (minimum 5 rows for testing)

3. Click **"Import Excel"** button

4. Select your test file

5. Last 5 orders appear in dashboard

### Test Order Management
1. Check the "Done" checkbox on an order
2. Status should change to green with "DONE" badge
3. Uncheck to revert to "NOT DONE YET"

### Test Export
1. Click **"Export Excel"** button
2. File downloads with name: `Orders_DD_MM_YYYY.xlsx`
3. Open file and verify:
   - All original columns present
   - New "ACTION" column added
   - Status shows "DONE" or "NOT DONE YET"

---

## 📋 Example Excel File Format

| DATE | CHALLAN NO | GATE PASS NO | BUYER | ORDER NO | STYLE | ITEM | COLOUR | ORDER QTY | GMTS SHIP. QTY |
|------|-----------|-------------|-------|----------|-------|------|--------|-----------|----------------|
| 2026-04-01 | CH001 | GP001 | XYZ Corp | ORD001 | STY01 | T-Shirt | Red | 100 | 95 |
| 2026-04-02 | CH002 | GP002 | ABC Ltd | ORD002 | STY02 | Shirt | Blue | 50 | 50 |
| 2026-04-03 | CH003 | GP003 | DEF Inc | ORD003 | STY03 | Pants | Black | 75 | 60 |
| 2026-04-04 | CH004 | GP004 | GHI Co | ORD004 | STY04 | Jacket | Green | 25 | 20 |
| 2026-04-05 | CH005 | GP005 | JKL Ltd | ORD005 | STY05 | Dress | Purple | 40 | 35 |

---

## 🔧 Troubleshooting

| Issue | Solution |
|-------|----------|
| Extension doesn't load | Check folder path, ensure all files present |
| Import fails | Verify Excel has exact column names |
| Data vanishes | Browser cache cleared - export periodically |
| IDs not copying | Enable clipboard permissions in browser |
| Last 5 orders not showing | Need minimum 5 rows in import |

---

## 💾 Data Storage

- **Location**: Browser's local storage (chrome.storage.local)
- **Persistence**: Survives popup close, persists on reload
- **Cleared When**: Browser data is cleared or extension uninstalled
- **Backup**: Use "Export Excel" regularly to backup data

---

## 📁 File Descriptions

| File | Purpose |
|------|---------|
| `manifest.json` | Extension configuration & permissions |
| `popup.html` | Dashboard UI (350px width) |
| `popup.js` | All JavaScript logic |
| `background.js` | Service worker (Manifest V3) |
| `README.md` | Full documentation |
| `.gitignore` | Git ignore patterns |

---

## ✨ Features Checklist

- ✅ Sequential ID Generator (ACL-DD/MM/YY-XXXX)
- ✅ Auto-incrementing counter with localStorage
- ✅ Excel import with SheetJS (xlsx library)
- ✅ Display last 5 orders
- ✅ Copy ORDER NO functionality
- ✅ Done/Not Done status tracking
- ✅ Persistent data storage
- ✅ Excel export with ACTION column
- ✅ Responsive 350px dashboard
- ✅ Vanilla JavaScript (no frameworks)
- ✅ Manifest V3 compliant
- ✅ Error handling & notifications

---

## 🆘 Getting Help

Check the main [README.md](README.md) for detailed feature descriptions and advanced usage.

For issues:
1. Check browser console: F12 > Console tab
2. Review Excel column names
3. Ensure browser storage is enabled
4. Try clearing browser cache (data will reset)

---

**Ready to use! Open edge://extensions and load unpacked.**
