document.addEventListener('DOMContentLoaded', function() {
  const idDisplay = document.getElementById('id-text');
  const copyBtn = document.getElementById('copy-btn');

  // 1. Get the current date (DD/MM/YY)
  const now = new Date();
  const dateStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getFullYear()).slice(-2)}`;

  // 2. Retrieve the current ID from storage (Don't increase it yet!)
  chrome.storage.local.get(['lastId'], function(result) {
    let currentNumber = (result && result.lastId) ? result.lastId : 1; // Start at 1 if new
    const formattedNumber = String(currentNumber).padStart(4, '0');
    
    // 3. Create the ID string
    const fullId = `ACL-${dateStr}-${formattedNumber}`;
    idDisplay.textContent = fullId;

    // 4. Handle the Click Event
    copyBtn.addEventListener('click', () => {
      // A. Copy the current ID to clipboard
      navigator.clipboard.writeText(fullId).then(() => {
        
        // B. Increase the number for the NEXT time
        let nextNumber = currentNumber + 1;
        chrome.storage.local.set({ lastId: nextNumber });

        // C. Visual Feedback
        copyBtn.textContent = "Copied & Updated!";
        copyBtn.style.background = "#28a745";
        
        // D. Update the display text immediately so you see the new ID
        const nextFormatted = String(nextNumber).padStart(4, '0');
        idDisplay.textContent = `ACL-${dateStr}-${nextFormatted}`;

        // E. Reset button text after 1.5 seconds
        setTimeout(() => {
          copyBtn.textContent = "Copy ID";
          copyBtn.style.background = "#007bff";
          // Close the popup automatically or let user see the new number
        }, 1500);
      });
    });
  });
});