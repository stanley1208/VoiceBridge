// Content script - runs on YouTube pages
// Handles YouTube player control and video info extraction

console.log('[YT Transcript Search] Content script loaded');

// State
let isAgentConnected = false;

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Content] Received message:', message.type);
  
  switch (message.type) {
    case 'AGENT_CONNECTED':
      isAgentConnected = true;
      showNotification('Voice agent connected! Start speaking.');
      break;
      
    case 'AGENT_DISCONNECTED':
      isAgentConnected = false;
      showNotification('Voice agent disconnected');
      break;
      
    case 'VIDEO_PAGE_READY':
      extractVideoInfo();
      break;
      
    case 'GET_VIDEO_INFO':
      sendResponse(getVideoInfo());
      break;
      
    case 'CLIENT_ACTION':
      handleClientAction(message.action, message.payload);
      sendResponse({ success: true });
      break;
  }
  
  return true;
});

// ============================================================================
// CLIENT ACTION HANDLERS
// ============================================================================

function handleClientAction(action, payload) {
  console.log('[Content] Handling client action:', action, payload);
  
  switch (action) {
    case 'seek_video':
      seekVideo(payload.time_s);
      break;
      
    case 'show_results':
      // Results are shown in sidepanel, but we can highlight on page
      highlightTimestamps(payload.matches);
      break;
      
    case 'show_answer':
      // Answer shown in sidepanel
      break;
      
    case 'set_status':
      showNotification(payload.text);
      break;
      
    default:
      console.warn('[Content] Unknown client action:', action);
  }
}

// ============================================================================
// YOUTUBE PLAYER CONTROL
// ============================================================================

function getYouTubePlayer() {
  // Get the YouTube video player element
  const video = document.querySelector('video.html5-main-video');
  if (!video) {
    console.warn('[Content] YouTube player not found');
    return null;
  }
  return video;
}

function seekVideo(timeSeconds) {
  const player = getYouTubePlayer();
  if (!player) {
    showNotification('Could not find video player');
    return false;
  }
  
  // Validate time
  if (timeSeconds < 0) {
    timeSeconds = 0;
  }
  if (timeSeconds > player.duration) {
    showNotification('Timestamp exceeds video length');
    return false;
  }
  
  // Seek to timestamp
  player.currentTime = timeSeconds;
  
  // Format time for display
  const formatted = formatTime(timeSeconds);
  showNotification(`Jumped to ${formatted}`);
  
  console.log('[Content] Seeked to:', timeSeconds, 'seconds');
  return true;
}

function getVideoInfo() {
  const player = getYouTubePlayer();
  const url = window.location.href;
  
  // Extract video ID from URL
  const videoIdMatch = url.match(/[?&]v=([^&]+)/);
  const videoId = videoIdMatch ? videoIdMatch[1] : null;
  
  // Get title
  const titleElement = document.querySelector('h1.ytd-video-primary-info-renderer, h1.ytd-watch-metadata yt-formatted-string');
  const title = titleElement?.textContent?.trim() || document.title.replace(' - YouTube', '');
  
  // Get channel
  const channelElement = document.querySelector('#channel-name a, ytd-channel-name a');
  const channel = channelElement?.textContent?.trim() || 'Unknown Channel';
  
  // Get duration
  const duration = player ? Math.floor(player.duration) : 0;
  
  return {
    video_id: videoId,
    title,
    channel,
    duration_s: duration,
    url: url,
    current_time: player ? Math.floor(player.currentTime) : 0
  };
}

function extractVideoInfo() {
  const info = getVideoInfo();
  console.log('[Content] Video info:', info);
  
  // Send to background for agent context
  chrome.runtime.sendMessage({
    type: 'VIDEO_INFO_UPDATE',
    info
  });
}

// ============================================================================
// UI HELPERS
// ============================================================================

function formatTime(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function showNotification(message, duration = 3000) {
  // Remove existing notification
  const existing = document.getElementById('yt-transcript-notification');
  if (existing) {
    existing.remove();
  }
  
  // Create notification element
  const notification = document.createElement('div');
  notification.id = 'yt-transcript-notification';
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 80px;
    right: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    font-family: 'YouTube Sans', 'Roboto', sans-serif;
    font-size: 14px;
    font-weight: 500;
    z-index: 9999;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    animation: slideIn 0.3s ease-out;
  `;
  
  document.body.appendChild(notification);
  
  // Auto-remove after duration
  setTimeout(() => {
    notification.style.animation = 'slideOut 0.3s ease-in';
    setTimeout(() => notification.remove(), 300);
  }, duration);
}

function highlightTimestamps(matches) {
  if (!matches || matches.length === 0) return;
  
  // This could highlight segments in the progress bar or add markers
  // For now, just log
  console.log('[Content] Highlighting matches:', matches.length);
  
  // Create visual markers on the progress bar (optional enhancement)
  const progressBar = document.querySelector('.ytp-progress-bar');
  if (progressBar && matches.length > 0) {
    const player = getYouTubePlayer();
    if (!player) return;
    
    const duration = player.duration;
    
    matches.forEach((match, index) => {
      const percentage = (match.start_s / duration) * 100;
      
      // Create marker
      const marker = document.createElement('div');
      marker.className = 'yt-transcript-marker';
      marker.style.cssText = `
        position: absolute;
        left: ${percentage}%;
        top: -4px;
        width: 8px;
        height: 8px;
        background: #667eea;
        border-radius: 50%;
        transform: translateX(-50%);
        z-index: 100;
        cursor: pointer;
      `;
      marker.title = `${formatTime(match.start_s)}: ${match.text.slice(0, 50)}...`;
      marker.addEventListener('click', () => seekVideo(match.start_s));
      
      progressBar.appendChild(marker);
    });
  }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

// Add CSS animation keyframes
const style = document.createElement('style');
style.textContent = `
  @keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }
  @keyframes slideOut {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
  }
`;
document.head.appendChild(style);

// Initial extraction when script loads
if (window.location.href.includes('youtube.com/watch')) {
  // Wait for page to fully load
  setTimeout(extractVideoInfo, 1500);
}

console.log('[YT Transcript Search] Content script ready');
