// Excel/CSV Parser - Local Implementation
// Uses SheetJS (XLSX) which is loaded in popup.html natively.

class SimpleExcelParser {
    static async parseFile(file) {
        return new Promise((resolve, reject) => {
            if (typeof XLSX === 'undefined') {
                return reject(new Error('SheetJS (XLSX) library not loaded.'));
            }

            if (!file) {
                return reject(new Error('No file selected.'));
            }

            const reader = new FileReader();
            
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    
                    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
                        throw new Error('The file contains no sheets.');
                    }
                    
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    
                    // Convert sheet to JSON array
                    const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "", raw: false });
                    
                    if (!jsonData || jsonData.length === 0) {
                        throw new Error('No data rows found in the first sheet.');
                    }

                    console.log(`[Parser] Successfully parsed ${jsonData.length} rows.`);
                    resolve(jsonData);
                } catch (error) {
                    console.error("[Parser Error]:", error);
                    reject(new Error(error.message || "Failed to parse the file."));
                }
            };
            
            reader.onerror = () => reject(new Error('File reading failed.'));
            reader.readAsArrayBuffer(file);
        });
    }
}

// Make parser available globally
window.SimpleExcelParser = SimpleExcelParser;
console.log('✓ SimpleExcelParser loaded - Excel/CSV parsing ready');
