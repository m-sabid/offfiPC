# Pin Feature Documentation

## Overview
The new **Pin Feature** allows you to control whether the extension closes automatically when clicking outside of it.

## How It Works

### **Unpinned Mode** (Default) 📂
- **Behavior**: Extension closes automatically when you click outside
- **Button Appearance**: Regular 📌 button
- **Use Case**: Quick access popup, takes minimal screen space
- **Indicator**: No yellow dot on the pin button

### **Pinned Mode** ✅ 
- **Behavior**: Extension opens as **detached window** on top of all browser tabs and windows
- **Always-On-Top**: Window stays visible above other windows (doesn't hide behind other apps)
- **Button Appearance**: Highlighted pin with yellow indicator dot
- **Use Case**: Keep working with extension visible while accessing other browser tabs and windows
- **Indicator**: Yellow dot appears on the 📌 button
- **Close Button**: Red ✕ button appears in header (only visible when pinned)

## Toggle Pin Feature

### In Chrome Extension
1. Click the **📌 Pin button** in the header
2. First click: Extension opens as detached window (Pinned mode)
3. Extension now stays open until you close it manually

### In Test Version (Browser)
1. Click the **📌 Pin button** in the header
2. Visual feedback: Button highlights with yellow dot
3. Close button (✕) appears
4. To close: Click the red ✕ button

## Visual Indicators

| State | Button | Indicator | Close Button |
|-------|--------|-----------|--------------|
| **Unpinned** | 📌 Normal | None | Hidden |
| **Pinned** | 📌 Highlighted | 🟡 Yellow dot | Visible |

## Storage & Persistence
- Pin state is saved in Chrome's local storage
- When you reopen the extension, it remembers your pin preference
- Pinned state persists across browser sessions

## Technical Details

### For Chrome Extension
```javascript
// Clicking pin button:
1. Toggles isPinned boolean
2. Saves state to chrome.storage.local
3. If pinning: Opens extension as detached window using chrome.windows.create()
4. Closes the popup after opening as window
```

### For Test Version
```javascript
// Clicking pin button:
1. Toggles isPinned boolean
2. Saves state to localStorage
3. Shows/hides close button
4. Updates button styling with visual feedback
```

## Keyboard Shortcuts
Currently, the pin feature is only accessible via mouse click. Future versions could add keyboard shortcuts like:
- `Ctrl + P` to toggle pin state
- `Ctrl + W` to close (when pinned)
- `Ctrl + Alt + P` to quickly pin/unpin

## Always-On-Top Window

When pinned, the extension window stays on top of:
- ✅ All browser tabs
- ✅ Other applications
- ✅ Other windows
- ✅ Full-screen content (may vary by OS)

This is perfect for:
- **Multi-tasking**: Work with extension visible while browsing
- **Monitoring**: Keep extension in view while using other apps
- **Productivity**: Never lose sight of your order list
- **Reference**: Check data while filling forms in other windows

## Troubleshooting

### Pin button not working?
- Ensure JavaScript is enabled
- Refresh the extension
- Clear browser cache and reload

### Extension closes immediately after pinning?
- Check if you're on a system that doesn't support detached windows
- Try the test version first to verify functionality

### Can't close pinned extension?
- Click the red ✕ button in the header (only visible when pinned)
- Or unpin it (toggle 📌 button) and click outside

## Future Enhancements
- Add keyboard shortcut to toggle pin
- Remember window size/position when pinned
- Add minimize button when pinned
- Multi-monitor positioning options
- Auto-pin on first launch option

## Icon Meanings

| Icon | Meaning |
|------|---------|
| 📌 | Pin toggle button |
| 🌙 | Dark mode toggle |
| ✕ | Close button (only when pinned) |
| 🟡 | Active/pinned indicator dot |
| 📂 | No pending orders |
| ✨ | History is empty |

