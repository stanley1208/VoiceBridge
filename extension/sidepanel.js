// Sidepanel script - VocalBridge LiveKit Integration

// ============================================================================
// VOCALBRIDGE CONFIGURATION
// ============================================================================

const VOCALBRIDGE_CONFIG = {
  agentId: 'ea1e3ee9-6d49-4e0d-b795-f3aa7cac7985',
  apiKey: 'vb_TWUpIrxPGRPQw4kUUsGqqAqvdfbvSPN_wI_30IVCl38',
  tokenEndpoint: 'https://vocalbridgeai.com/api/v1/token'
};

// ============================================================================
// DOM ELEMENTS
// ============================================================================

const statusText = document.getElementById('status-text');
const statusDot = document.querySelector('.status-dot');
const voiceBtn = document.getElementById('voice-btn');
const voiceBtnText = document.getElementById('voice-btn-text');
const answerSection = document.getElementById('answer-section');
const answerContent = document.getElementById('answer-content');
const answerCitations = document.getElementById('answer-citations');
const resultsSection = document.getElementById('results-section');
const resultsQuery = document.getElementById('results-query');
const resultsList = document.getElementById('results-list');
const emptyState = document.getElementById('empty-state');
const videoTitle = document.getElementById('video-title');
const videoMeta = document.getElementById('video-meta');

// ============================================================================
// STATE
// ============================================================================

let isConnected = false;
let isListening = false;
let currentVideoInfo = null;
let room = null;
let localAudioTrack = null;

// ============================================================================
// LIVEKIT INTEGRATION
// ============================================================================

// LiveKit SDK is loaded via script tag in sidepanel.html
function getLiveKitClient() {
  if (window.LivekitClient) {
    return window.LivekitClient;
  }
  throw new Error('LiveKit SDK not loaded');
}

// Get LiveKit token from VocalBridge API
async function getVoiceToken() {
  setStatus('Getting token...', 'loading');
  
  try {
    const response = await fetch(VOCALBRIDGE_CONFIG.tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': VOCALBRIDGE_CONFIG.apiKey
      },
      body: JSON.stringify({
        agent_id: VOCALBRIDGE_CONFIG.agentId
      })
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token request failed: ${response.status} - ${error}`);
    }
    
    const data = await response.json();
    console.log('[Sidepanel] Got token:', data);
    return data;
  } catch (error) {
    console.error('[Sidepanel] Token error:', error);
    throw error;
  }
}

// Connect to VocalBridge via LiveKit
async function connectToVocalBridge() {
  try {
    setStatus('Initializing...', 'loading');
    const LivekitClient = getLiveKitClient();
    
    // Get token
    const tokenData = await getVoiceToken();
    const { token, livekit_url } = tokenData;
    
    if (!token || !livekit_url) {
      throw new Error('Invalid token response - missing token or livekit_url');
    }
    
    setStatus('Connecting...', 'loading');
    
    // Create room
    room = new LivekitClient.Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    
    // Handle incoming audio from agent
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track, publication, participant) => {
      console.log('[Sidepanel] Track subscribed:', track.kind, participant.identity);
      
      if (track.kind === 'audio') {
        const audioElement = track.attach();
        audioElement.id = 'agent-audio';
        document.body.appendChild(audioElement);
        console.log('[Sidepanel] Agent audio attached');
      }
    });
    
    // Handle track unsubscribed
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach(el => el.remove());
    });
    
    // Handle data messages (for client actions)
    room.on(LivekitClient.RoomEvent.DataReceived, (payload, participant) => {
      try {
        const message = JSON.parse(new TextDecoder().decode(payload));
        console.log('[Sidepanel] Data received:', message);
        handleAgentMessage(message);
      } catch (e) {
        console.error('[Sidepanel] Failed to parse data message:', e);
      }
    });
    
    // Handle connection state changes
    room.on(LivekitClient.RoomEvent.ConnectionStateChanged, (state) => {
      console.log('[Sidepanel] Connection state:', state);
      if (state === 'disconnected') {
        handleDisconnect();
      }
    });
    
    // Handle participant events
    room.on(LivekitClient.RoomEvent.ParticipantConnected, (participant) => {
      console.log('[Sidepanel] Participant connected:', participant.identity);
    });
    
    // Connect to room
    await room.connect(livekit_url, token);
    console.log('[Sidepanel] Connected to room:', room.name);
    
    isConnected = true;
    setStatus('Connected', 'connected');
    voiceBtnText.textContent = 'Click to speak';
    
    return true;
  } catch (error) {
    console.error('[Sidepanel] Connection error:', error);
    setStatus('Connection failed', 'error');
    isConnected = false;
    return false;
  }
}

// Start publishing microphone
async function startMicrophone() {
  if (!room || !isConnected) {
    console.error('[Sidepanel] Not connected to room');
    return false;
  }
  
  try {
    setStatus('Starting mic...', 'loading');
    
    // Enable microphone
    await room.localParticipant.setMicrophoneEnabled(true);
    
    isListening = true;
    setStatus('Listening', 'connected');
    voiceBtn.classList.add('listening');
    voiceBtnText.textContent = 'Listening... (click to stop)';
    
    console.log('[Sidepanel] Microphone enabled');
    return true;
  } catch (error) {
    console.error('[Sidepanel] Microphone error:', error);
    setStatus('Mic error', 'error');
    return false;
  }
}

// Stop publishing microphone
async function stopMicrophone() {
  if (!room) return;
  
  try {
    await room.localParticipant.setMicrophoneEnabled(false);
    
    isListening = false;
    setStatus('Connected', 'connected');
    voiceBtn.classList.remove('listening');
    voiceBtnText.textContent = 'Click to speak';
    
    console.log('[Sidepanel] Microphone disabled');
  } catch (error) {
    console.error('[Sidepanel] Stop mic error:', error);
  }
}

// Disconnect from room
async function disconnectFromVocalBridge() {
  if (room) {
    await room.disconnect();
    room = null;
  }
  handleDisconnect();
}

function handleDisconnect() {
  isConnected = false;
  isListening = false;
  setStatus('Disconnected', 'error');
  voiceBtn.classList.remove('listening');
  voiceBtnText.textContent = 'Click to connect';
  
  // Remove agent audio element
  const audioEl = document.getElementById('agent-audio');
  if (audioEl) audioEl.remove();
}

// Handle messages from agent (client actions)
function handleAgentMessage(message) {
  console.log('[Sidepanel] Agent message:', message);
  
  // Handle different message types
  if (message.type === 'client_action' || message.action) {
    const action = message.action || message.type;
    const payload = message.payload || message.data || message;
    handleClientAction(action, payload);
  }
}

// ============================================================================
// VOICE CONTROL
// ============================================================================

voiceBtn.addEventListener('click', async () => {
  // Get video info from content script first
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log('[Sidepanel] Current tab:', tab?.url);
    
    if (tab && tab.url?.includes('youtube.com/watch')) {
      // Extract video ID from URL directly as backup
      const urlMatch = tab.url.match(/[?&]v=([^&]+)/);
      const videoIdFromUrl = urlMatch ? urlMatch[1] : null;
      console.log('[Sidepanel] Video ID from URL:', videoIdFromUrl);
      
      // Try to get full video info from content script
      chrome.tabs.sendMessage(tab.id, { type: 'GET_VIDEO_INFO' }, async (videoInfo) => {
        // If content script didn't respond, create basic info from URL
        const finalVideoInfo = videoInfo || {
          video_id: videoIdFromUrl,
          title: tab.title?.replace(' - YouTube', '') || 'Unknown',
          url: tab.url
        };
        
        console.log('[Sidepanel] Video info to store:', finalVideoInfo);
        
        // Store video info for the popup to access
        await chrome.storage.local.set({ currentVideo: finalVideoInfo });
        
        // Open voice popup
        const width = 400;
        const height = 500;
        const left = window.screen.width - width - 50;
        const top = 100;
        
        window.open(
          chrome.runtime.getURL('voice.html'),
          'VoiceChat',
          `width=${width},height=${height},left=${left},top=${top},resizable=yes`
        );
      });
    } else {
      // No YouTube video, open anyway
      console.log('[Sidepanel] Not on YouTube video page');
      const width = 400;
      const height = 500;
      window.open(chrome.runtime.getURL('voice.html'), 'VoiceChat', `width=${width},height=${height}`);
    }
  } catch (e) {
    console.error('[Sidepanel] Error getting video info:', e);
    window.open(chrome.runtime.getURL('voice.html'), 'VoiceChat', 'width=400,height=500');
  }
  
  setStatus('Voice chat opened', 'connected');
});

// ============================================================================
// CLIENT ACTION HANDLERS
// ============================================================================

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[Sidepanel] Chrome message:', message);
  
  if (message.type === 'SIDEPANEL_UPDATE') {
    handleClientAction(message.action, message.payload);
  }
  
  if (message.type === 'VIDEO_INFO_UPDATE') {
    updateVideoInfo(message.info);
  }
});

function handleClientAction(action, payload) {
  console.log('[Sidepanel] Client action:', action, payload);
  
  switch (action) {
    case 'show_results':
      showResults(payload.query, payload.matches);
      break;
      
    case 'show_answer':
      showAnswer(payload.answer, payload.citations);
      break;
      
    case 'set_status':
      setStatus(payload.text, 'loading');
      // Reset status after a few seconds
      setTimeout(() => {
        if (isConnected) setStatus('Connected', 'connected');
      }, 3000);
      break;
      
    case 'seek_video':
      // Send to content script
      seekToTime(payload.time_s);
      setStatus(`Jumped to ${formatTime(payload.time_s)}`, 'connected');
      break;
      
    default:
      console.log('[Sidepanel] Unknown action:', action);
  }
}

// ============================================================================
// UI UPDATE FUNCTIONS
// ============================================================================

function showResults(query, matches) {
  // Hide empty state
  emptyState.classList.add('hidden');
  
  // Show results section
  resultsSection.classList.remove('hidden');
  resultsQuery.textContent = `"${query}"`;
  
  // Clear previous results
  resultsList.innerHTML = '';
  
  if (!matches || matches.length === 0) {
    resultsList.innerHTML = `
      <div class="result-item">
        <div class="result-text">No matches found for "${query}"</div>
      </div>
    `;
    return;
  }
  
  // Render results
  matches.forEach((match, index) => {
    const item = document.createElement('div');
    item.className = 'result-item';
    item.innerHTML = `
      <div class="result-time">${formatTime(match.start_s)}</div>
      <div class="result-text">${escapeHtml(match.text)}</div>
      ${match.score ? `<div class="result-score">Relevance: ${Math.round(match.score * 100)}%</div>` : ''}
    `;
    
    // Click to seek
    item.addEventListener('click', () => {
      seekToTime(match.start_s);
    });
    
    resultsList.appendChild(item);
  });
  
  setStatus(`Found ${matches.length} results`, 'connected');
}

function showAnswer(answer, citations) {
  // Hide empty state
  emptyState.classList.add('hidden');
  
  // Show answer section
  answerSection.classList.remove('hidden');
  answerContent.textContent = answer;
  
  // Render citations
  answerCitations.innerHTML = '';
  
  if (citations && citations.length > 0) {
    citations.forEach(time => {
      const tag = document.createElement('span');
      tag.className = 'citation-tag';
      tag.textContent = typeof time === 'number' ? formatTime(time) : time;
      tag.addEventListener('click', () => {
        const seconds = typeof time === 'number' ? time : parseTime(time);
        seekToTime(seconds);
      });
      answerCitations.appendChild(tag);
    });
  }
  
  setStatus('Ready', 'connected');
}

function setStatus(text, state = 'connected') {
  statusText.textContent = text;
  statusDot.className = 'status-dot';
  
  if (state === 'error') {
    statusDot.classList.add('error');
  } else if (state === 'loading') {
    statusDot.classList.add('loading');
  }
}

function updateVideoInfo(info) {
  currentVideoInfo = info;
  
  if (info) {
    videoTitle.textContent = info.title || 'Unknown video';
    videoMeta.textContent = info.channel ? `${info.channel} • ${formatTime(info.duration_s)}` : '';
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '0:00';
  
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function parseTime(timeStr) {
  const parts = timeStr.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parseInt(timeStr) || 0;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function seekToTime(seconds) {
  // Send seek command to content script via background
  chrome.runtime.sendMessage({
    type: 'CLIENT_ACTION',
    action: 'seek_video',
    payload: { time_s: seconds }
  });
}

// ============================================================================
// INITIALIZATION
// ============================================================================

async function init() {
  console.log('[Sidepanel] Initializing...');
  
  // Get current tab and request video info
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tab && tab.url?.includes('youtube.com/watch')) {
      chrome.tabs.sendMessage(tab.id, { type: 'GET_VIDEO_INFO' }, (response) => {
        if (response) {
          updateVideoInfo(response);
        }
      });
    }
  } catch (error) {
    console.error('[Sidepanel] Init error:', error);
  }
  
  setStatus('Ready to connect', 'connected');
  voiceBtnText.textContent = 'Click to connect';
}

init();
