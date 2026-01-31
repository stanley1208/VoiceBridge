# YouTube Transcript Search - Chrome Extension

Voice-powered YouTube transcript search using VocalBridge.

## Setup

### 1. Create Icons

Before loading the extension, create PNG icons in `icons/`:
- `icon16.png` (16x16)
- `icon48.png` (48x48)
- `icon128.png` (128x128)

Quick option: Use any placeholder PNGs or convert the SVG provided.

### 2. Configure VocalBridge

Update these files with your VocalBridge credentials:

**`background.js`** (line ~12):
```javascript
const VOCALBRIDGE_CONFIG = {
  agentId: 'YOUR_AGENT_ID',  // From VocalBridge dashboard
  apiKey: 'YOUR_API_KEY',
  wsUrl: 'wss://api.vocalbridge.com/v1/connect'
};
```

**`sidepanel.js`** (line ~25):
```javascript
const VOCALBRIDGE_CONFIG = {
  agentId: 'YOUR_AGENT_ID',
  apiKey: 'YOUR_API_KEY'
};
```

### 3. Load Extension in Chrome

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top right)
3. Click **Load unpacked**
4. Select the `extension` folder
5. The extension icon should appear in your toolbar

### 4. Test

1. Go to any YouTube video
2. Click the extension icon
3. Click **Open Side Panel**
4. Click the microphone button to start speaking

## File Structure

```
extension/
├── manifest.json      # Extension configuration
├── background.js      # Service worker (VocalBridge connection)
├── content.js         # YouTube page integration
├── content.css        # YouTube page styles
├── popup.html/js      # Extension popup UI
├── sidepanel.html     # Side panel UI
├── sidepanel.css      # Side panel styles
├── sidepanel.js       # Side panel logic
└── icons/             # Extension icons
```

## Features

- **Voice control**: Click to speak, agent responds
- **Search results**: Displayed in side panel
- **Seek to time**: Click any result to jump
- **Timestamps**: Clickable citation links
- **Status updates**: Shows connection and search status

## TODO (VocalBridge Integration)

The current code has placeholder comments for VocalBridge/LiveKit integration.
You need to:

1. Install LiveKit client SDK
2. Get connection token from VocalBridge
3. Implement audio capture and streaming
4. Handle incoming audio playback
5. Handle client action events from agent

See VocalBridge documentation for SDK usage.
