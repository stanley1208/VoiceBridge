// Popup script - handles popup UI and connection management

document.addEventListener('DOMContentLoaded', async () => {
  const ytStatus = document.getElementById('yt-status');
  const agentStatus = document.getElementById('agent-status');
  const connectBtn = document.getElementById('connect-btn');
  const sidepanelBtn = document.getElementById('sidepanel-btn');
  const errorContainer = document.getElementById('error-container');
  
  let currentTab = null;
  let isOnYouTube = false;
  let isConnected = false;
  
  // Check current tab
  async function checkCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      currentTab = tab;
      
      if (tab.url && tab.url.includes('youtube.com/watch')) {
        ytStatus.textContent = 'Video detected';
        ytStatus.className = 'status-value connected';
        isOnYouTube = true;
        connectBtn.disabled = false;
      } else if (tab.url && tab.url.includes('youtube.com')) {
        ytStatus.textContent = 'No video';
        ytStatus.className = 'status-value warning';
        isOnYouTube = false;
        connectBtn.disabled = true;
      } else {
        ytStatus.textContent = 'Not on YouTube';
        ytStatus.className = 'status-value disconnected';
        isOnYouTube = false;
        connectBtn.disabled = true;
      }
    } catch (error) {
      console.error('Error checking tab:', error);
      showError('Could not check current tab');
    }
  }
  
  // Check agent connection status
  async function checkAgentStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_CONNECTION_STATUS' });
      isConnected = response?.connected || false;
      
      if (isConnected) {
        agentStatus.textContent = 'Connected';
        agentStatus.className = 'status-value connected';
        connectBtn.textContent = 'Disconnect';
      } else {
        agentStatus.textContent = 'Disconnected';
        agentStatus.className = 'status-value disconnected';
        connectBtn.textContent = 'Open Voice Panel';
      }
    } catch (error) {
      console.error('Error checking agent status:', error);
    }
  }
  
  // Handle connect/disconnect
  connectBtn.addEventListener('click', async () => {
    if (!currentTab) return;
    
    connectBtn.disabled = true;
    
    try {
      if (isConnected) {
        // Disconnect
        await chrome.runtime.sendMessage({ type: 'DISCONNECT_AGENT' });
      } else {
        // Connect and open sidepanel
        await chrome.runtime.sendMessage({ 
          type: 'CONNECT_AGENT',
          tabId: currentTab.id 
        });
      }
      
      // Refresh status
      await checkAgentStatus();
    } catch (error) {
      console.error('Connection error:', error);
      showError('Failed to connect to agent');
    }
    
    connectBtn.disabled = !isOnYouTube;
  });
  
  // Open side panel
  sidepanelBtn.addEventListener('click', async () => {
    if (currentTab) {
      try {
        await chrome.sidePanel.open({ tabId: currentTab.id });
        window.close();
      } catch (error) {
        console.error('Error opening side panel:', error);
        showError('Could not open side panel');
      }
    }
  });
  
  // Show error message
  function showError(message) {
    errorContainer.innerHTML = `<div class="error-msg">${message}</div>`;
    setTimeout(() => {
      errorContainer.innerHTML = '';
    }, 5000);
  }
  
  // Initial checks
  await checkCurrentTab();
  await checkAgentStatus();
});
