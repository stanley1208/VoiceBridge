// Background service worker for VocalBridge connection
// Handles communication between VocalBridge agent and content scripts

// Store connection state
let isConnected = false;
let currentTabId = null;

// VocalBridge configuration - UPDATE THESE VALUES
const VOCALBRIDGE_CONFIG = {
  // Get these from your VocalBridge dashboard
  agentId: 'YOUR_AGENT_ID', // Replace with your agent ID
  apiKey: 'YOUR_API_KEY',   // Replace with your API key
  wsUrl: 'wss://api.vocalbridge.com/v1/connect' // VocalBridge WebSocket URL
};

// Listen for messages from popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Background] Received message:', message.type);
  
  switch (message.type) {
    case 'GET_CONNECTION_STATUS':
      sendResponse({ connected: isConnected });
      break;
      
    case 'CONNECT_AGENT':
      handleConnect(message.tabId).then(sendResponse);
      return true; // Async response
      
    case 'DISCONNECT_AGENT':
      handleDisconnect().then(sendResponse);
      return true;
      
    case 'CLIENT_ACTION':
      // Forward client actions from VocalBridge to content script
      forwardClientAction(message.action, message.payload);
      sendResponse({ success: true });
      break;
      
    case 'GET_VIDEO_INFO':
      // Request video info from content script
      getVideoInfo(sender.tab?.id || currentTabId).then(sendResponse);
      return true;
  }
});

// Handle connection to VocalBridge
async function handleConnect(tabId) {
  try {
    currentTabId = tabId;
    isConnected = true;
    
    // Open side panel
    await chrome.sidePanel.open({ tabId });
    
    // Notify content script
    chrome.tabs.sendMessage(tabId, { type: 'AGENT_CONNECTED' });
    
    console.log('[Background] Connected to VocalBridge');
    return { success: true };
  } catch (error) {
    console.error('[Background] Connection error:', error);
    return { success: false, error: error.message };
  }
}

// Handle disconnection
async function handleDisconnect() {
  isConnected = false;
  
  if (currentTabId) {
    chrome.tabs.sendMessage(currentTabId, { type: 'AGENT_DISCONNECTED' });
  }
  
  currentTabId = null;
  console.log('[Background] Disconnected from VocalBridge');
  return { success: true };
}

// Forward client actions to content script
function forwardClientAction(action, payload) {
  if (!currentTabId) {
    console.warn('[Background] No active tab for client action');
    return;
  }
  
  chrome.tabs.sendMessage(currentTabId, {
    type: 'CLIENT_ACTION',
    action,
    payload
  });
  
  // Also send to sidepanel
  chrome.runtime.sendMessage({
    type: 'SIDEPANEL_UPDATE',
    action,
    payload
  });
}

// Get video info from content script
async function getVideoInfo(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, { type: 'GET_VIDEO_INFO' }, (response) => {
      resolve(response || { error: 'Could not get video info' });
    });
  });
}

// Listen for tab updates to detect YouTube navigation
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url?.includes('youtube.com/watch')) {
    // Notify that we're on a YouTube video page
    chrome.tabs.sendMessage(tabId, { type: 'VIDEO_PAGE_READY' });
  }
});

// Enable side panel on YouTube
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (!tab.url) return;
  
  const isYouTube = tab.url.includes('youtube.com');
  
  await chrome.sidePanel.setOptions({
    tabId,
    path: 'sidepanel.html',
    enabled: isYouTube
  });
});
