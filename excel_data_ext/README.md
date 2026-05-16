# Garment Store Order Manager Extension

A high-performance Microsoft Edge Browser Extension (Manifest V3) designed for garment store/factory workspace management.

## Features

### 1. Sequential ID Generator
- **Format**: ACL-DD/MM/YY-XXXX
- **Auto-Update**: Date updates automatically based on system date
- **Counter**: Starts at 0001 and increments with each "Copy & Next" action
- **Smart Reset**: Counter resets automatically when the date changes
- **Actions**:
  - **Copy & Next**: Copy current ID to clipboard and increment counter
  - **Reset**: Manually reset the counter to 0001

### 2. Excel Order Manager
- **Import**: Upload Excel files (.xlsx, .xls) with order data
- **Required Columns**: DATE, CHALLAN NO, GATE PASS NO, BUYER, ORDER NO, STYLE, ITEM, COLOUR, ORDER QTY, GMTS SHIP. QTY
- **Display**: Shows the last 5 imported orders in the dashboard
- **Row Information**: 
  - ORDER NO (with copy button)
  - Comparison of ORDER QTY vs GMTS SHIP. QTY
  - Item and Style details
- **Actions**:
  - **Copy**: Copy ORDER NO to clipboard
  - **Checkbox**: Mark order as "DONE" or "NOT DONE YET"

### 3. Data Persistence
- All imported Excel data is stored in browser's localStorage
- ID serial number is persisted across sessions
- When a checkbox is clicked, the "ACTION" status updates in the stored data
- Data survives popup close/reopen

### 4. Export Functionality
- **Export Button**: Generate a new Excel file with all original columns
- **New Column**: "ACTION" column showing "DONE" or "NOT DONE YET" status
- **Filename**: Automatically named with date (e.g., Orders_15_4_2026.xlsx)

## How to Load the Extension

### In Microsoft Edge:
1. Open Microsoft Edge
2. Navigate to `edge://extensions/`
3. Enable "Developer mode" (toggle in top-right corner)
4. Click "Load unpacked"
5. Select the extension folder (e:\Hasibul\excel_data_ext)
6. The extension will appear in your toolbar

### Using the Extension:
1. Click the extension icon in the toolbar
2. The popup dashboard will open (350px wide)

## File Structure

```
excel_data_ext/
├── manifest.json      # Extension configuration (Manifest V3)
├── popup.html         # Dashboard UI (350px wide)
├── popup.js           # All extension logic
├── background.js      # Service worker (Manifest V3 requirement)
└── README.md          # This file
```

## Technical Details

### Technology Stack
- **Framework**: Vanilla JavaScript
- **Excel Library**: SheetJS (XLSX) - v2.18.12 (CDN)
- **Storage**: Chrome Storage API (localStorage)
- **UI**: Custom CSS with gradient design

### Browser Compatibility
- Microsoft Edge (Chromium-based)
- Also works on Chrome and other Chromium browsers

### Key Implementation Details

#### ID Generator Logic
- Generates ID in format: ACL-DD/MM/YY-XXXX
- Date fetched from system date
- Counter stored in chrome.storage.local
- Automatically resets when date changes
- Copy functionality uses native Clipboard API

#### Excel Import Process
1. File selected through hidden input element
2. FileReader API reads file as ArrayBuffer
3. SheetJS parses the workbook
4. JSON conversion with header mapping
5. Data stored in chrome.storage.local

#### Data Structure
Each order object contains:
```javascript
{
    id: number,
    date: string,
    challanNo: string,
    gatePassNo: string,
    buyer: string,
    orderNo: string,
    style: string,
    item: string,
    colour: string,
    orderQty: string,
    gmtsShipQty: string,
    action: 'DONE' | 'NOT DONE YET'
}
```

## Usage Examples

### Generate Sequential IDs
1. Click "Copy & Next" button
2. Current ID is copied to clipboard (e.g., ACL-15/04/26-0001)
3. Counter increments to 0002
4. Next ID will be ACL-15/04/26-0002

### Import Orders
1. Click "Import Excel" button
2. Select your Excel file with required columns
3. Last 5 orders display in the dashboard
4. All data is saved automatically

### Mark Orders as Complete
1. Check the "Done" checkbox on any order row
2. Status updates to "DONE" with green highlight
3. Data persists in localStorage

### Export Updated Orders
1. Click "Export Excel" button
2. New file downloads with all original columns + ACTION column
3. File is named with current date

## Features Included

✅ Manifest V3 compliant
✅ 350px responsive dashboard
✅ Sequential ID generation with auto-incrementing
✅ Excel import with SheetJS
✅ Persistent localStorage storage
✅ Action status tracking (DONE/NOT DONE YET)
✅ Excel export with new ACTION column
✅ Copy-to-clipboard functionality
✅ Date auto-update
✅ Professional gradient UI
✅ Vanilla JavaScript (no frameworks)
✅ Error handling and user feedback

## Tips & Best Practices

1. **Backup Data**: Periodically export your orders for backup
2. **Column Order**: Ensure Excel columns match exactly: DATE, CHALLAN NO, GATE PASS NO, BUYER, ORDER NO, STYLE, ITEM, COLOUR, ORDER QTY, GMTS SHIP. QTY
3. **Multiple Files**: You can import multiple files - new data will replace old data
4. **Date Reset**: ID counter resets automatically daily, no manual action needed
5. **Data Retention**: Clearing browser data/cache will reset all stored information

## Troubleshooting

**Problem**: Extension doesn't appear in toolbar
- **Solution**: Go to extensions page, ensure extension is enabled

**Problem**: Import shows error
- **Solution**: Check Excel column headers match exactly (case-sensitive for some systems)

**Problem**: Data disappeared
- **Solution**: If browser cache was cleared, data is permanently lost. Export regularly.

**Problem**: IDs not incrementing
- **Solution**: Ensure cookies/storage is enabled for Microsoft Edge

## Version
- **Version**: 1.0.0
- **Last Updated**: April 2026
- **Manifest Version**: V3

---

For support or modifications, ensure all files remain in the same directory.
