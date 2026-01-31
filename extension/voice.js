// Voice Chat - VocalBridge Connection

// Configuration
const CONFIG = {
  agentId: 'ea1e3ee9-6d49-4e0d-b795-f3aa7cac7985',
  apiKey: 'vb_TWUpIrxPGRPQw4kUUsGqqAqvdfbvSPN_wI_30IVCl38',
  tokenEndpoint: 'https://vocalbridgeai.com/api/v1/token'
};

// Elements
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const voiceBtn = document.getElementById('voice-btn');
const hintText = document.getElementById('hint-text');
const agentSpeaking = document.getElementById('agent-speaking');

// State
let room = null;
let isListening = false;
let isConnected = false;
let currentVideo = null;

// Get token
async function getToken() {
  const response = await fetch(CONFIG.tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': CONFIG.apiKey
    },
    body: JSON.stringify({ agent_id: CONFIG.agentId })
  });
  
  if (!response.ok) throw new Error('Token request failed');
  return response.json();
}

// Connect to VocalBridge
async function connect() {
  try {
    console.log('[Voice] Starting connection...');
    
    // Check if LiveKit is loaded
    if (!window.LivekitClient) {
      console.error('[Voice] LiveKit not loaded!');
      setStatus('LiveKit SDK not loaded', 'error');
      return;
    }
    
    // Get video info from storage
    try {
      const data = await chrome.storage.local.get('currentVideo');
      currentVideo = data.currentVideo;
      console.log('[Voice] Current video:', currentVideo);
      
      if (currentVideo?.title) {
        document.querySelector('.subtitle').textContent = currentVideo.title.substring(0, 40) + '...';
      } else if (currentVideo?.video_id) {
        document.querySelector('.subtitle').textContent = 'Video: ' + currentVideo.video_id;
      } else {
        document.querySelector('.subtitle').textContent = 'No video detected - tell agent the video ID';
        console.log('[Voice] No video detected. User should say video ID to agent.');
      }
    } catch (e) {
      console.log('[Voice] Error getting video info:', e);
      document.querySelector('.subtitle').textContent = 'Tell agent the video ID';
    }
    
    setStatus('Getting token...', 'loading');
    console.log('[Voice] Fetching token...');
    const { token, livekit_url } = await getToken();
    console.log('[Voice] Got token, connecting to:', livekit_url);
    
    setStatus('Connecting...', 'loading');
    const LivekitClient = window.LivekitClient;
    
    room = new LivekitClient.Room({
      adaptiveStream: true,
      dynacast: true
    });
    
    // Handle agent audio
    room.on(LivekitClient.RoomEvent.TrackSubscribed, (track, pub, participant) => {
      if (track.kind === 'audio') {
        const audio = track.attach();
        document.body.appendChild(audio);
        agentSpeaking.classList.add('active');
      }
    });
    
    room.on(LivekitClient.RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach(el => el.remove());
      agentSpeaking.classList.remove('active');
    });
    
    // Handle data messages (client actions)
    room.on(LivekitClient.RoomEvent.DataReceived, (payload) => {
      try {
        const msg = JSON.parse(new TextDecoder().decode(payload));
        handleClientAction(msg);
      } catch (e) {}
    });
    
    await room.connect(livekit_url, token);
    console.log('[Voice] Connected to room');
    
    // Send video context to agent if available
    if (currentVideo) {
      try {
        const videoContext = JSON.stringify({
          type: 'video_context',
          video_id: currentVideo.video_id,
          title: currentVideo.title,
          channel: currentVideo.channel,
          duration_s: currentVideo.duration_s,
          url: currentVideo.url
        });
        
        const encoder = new TextEncoder();
        await room.localParticipant.publishData(encoder.encode(videoContext), { reliable: true });
        console.log('[Voice] Sent video context to agent');
      } catch (e) {
        console.log('[Voice] Could not send video context:', e);
      }
    }
    
    isConnected = true;
    setStatus('Connected! Click to speak', 'connected');
    voiceBtn.disabled = false;
    hintText.textContent = 'Click the button and start talking';
    
    // Auto-start mic
    await startMic();
    
  } catch (error) {
    console.error('[Voice] Connection error:', error);
    setStatus('Failed: ' + error.message, 'error');
    hintText.innerHTML = 'Connection failed. <a href="#" id="retry-link">Retry</a>';
    document.getElementById('retry-link')?.addEventListener('click', () => location.reload());
  }
}

// Start microphone
async function startMic() {
  try {
    await room.localParticipant.setMicrophoneEnabled(true);
    isListening = true;
    voiceBtn.classList.add('listening');
    setStatus('Listening...', 'listening');
    hintText.textContent = 'Speak now! Click again to mute';
  } catch (error) {
    console.error('Mic error:', error);
    setStatus('Microphone error: ' + error.message, 'error');
    hintText.textContent = 'Please allow microphone access';
  }
}

// Stop microphone
async function stopMic() {
  await room.localParticipant.setMicrophoneEnabled(false);
  isListening = false;
  voiceBtn.classList.remove('listening');
  setStatus('Connected - Click to speak', 'connected');
  hintText.textContent = 'Click the button to start talking';
}

// Toggle mic
voiceBtn.addEventListener('click', async () => {
  if (!isConnected) return;
  
  if (isListening) {
    await stopMic();
  } else {
    await startMic();
  }
});

// Set status
function setStatus(text, state) {
  statusText.textContent = text;
  statusDot.className = 'status-dot';
  if (state) statusDot.classList.add(state);
}

// Handle client actions from agent
function handleClientAction(msg) {
  const action = msg.action || msg.type;
  const payload = msg.payload || msg.data || msg;
  
  // Send to parent extension
  if (chrome.runtime) {
    chrome.runtime.sendMessage({
      type: 'CLIENT_ACTION',
      action: action,
      payload: payload
    });
  }
}

// Start connection after page loads
window.addEventListener('load', () => {
  setTimeout(connect, 500);
});
