import { initDB, saveTranscript, getAllTranscripts, getTranscript, deleteTranscript } from './database.js';
import { getSettings, saveSettings, transcribeWithGemini, transcribeWithOpenAI, analyzeTranscriptWithGemini } from './api.js';
import { AudioEngine } from './audio.js';
import { UIManager, formatTime } from './ui.js';

// Native Browser Speech Recognition wrapper
class BrowserSpeechRecognizer {
  constructor() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.recognition = SpeechRecognition ? new SpeechRecognition() : null;
    if (this.recognition) {
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.lang = 'en-US';
    }
    this.segments = [];
    this.startTime = 0;
  }

  start(onResult) {
    if (!this.recognition) return;
    this.segments = [];
    this.startTime = Date.now();

    this.recognition.onresult = (event) => {
      const resultIndex = event.resultIndex;
      const transcript = event.results[resultIndex][0].transcript;
      const elapsed = (Date.now() - this.startTime) / 1000;

      // Estimate segment range
      const segment = {
        start: Math.max(0, elapsed - 4),
        end: elapsed,
        speaker: 'Speaker 1',
        text: transcript.trim()
      };

      this.segments.push(segment);
      onResult(this.segments);
    };

    this.recognition.start();
  }

  stop() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        console.warn('Speech recognition already stopped:', e);
      }
    }
    return this.segments;
  }
}

class App {
  constructor() {
    this.ui = new UIManager();
    this.audioEngine = new AudioEngine();
    this.speechRecognizer = new BrowserSpeechRecognizer();

    // App state
    this.settings = getSettings();
    this.activeSession = {
      id: null,
      title: 'New Dictation Session',
      date: new Date().toISOString(),
      duration: 0,
      transcript: [],
      audioBlob: null,
      summary: '',
      actionItems: ''
    };
    
    // Playback state
    this.audioElement = new Audio();
    this.isPlaying = false;
    this.visualizerAnimationId = null;

    this.init();
  }

  async init() {
    // Initialize DB
    await initDB();

    // Initial setups
    this.ui.resizeCanvas();
    window.addEventListener('resize', () => this.ui.resizeCanvas());
    this.updateEngineHeaderLabel();

    // Load history
    await this.loadHistoryList();

    // Register UI Event Listeners
    this.registerEvents();
  }

  updateEngineHeaderLabel() {
    const lbl = document.getElementById('current-engine-lbl');
    if (lbl) {
      if (this.settings.engine === 'webspeech') {
        lbl.textContent = 'Web Speech API';
      } else if (this.settings.engine === 'gemini') {
        lbl.textContent = `Gemini (${this.settings.geminiModel})`;
      } else if (this.settings.engine === 'openai') {
        lbl.textContent = 'OpenAI Whisper';
      }
    }
  }

  async loadHistoryList() {
    try {
      const records = await getAllTranscripts();
      this.ui.renderHistory(records, this.activeSession.id, (id) => this.loadSession(id));
    } catch (e) {
      console.error('Failed to load history list:', e);
    }
  }

  registerEvents() {
    // 1. Tab switches
    const tabRecord = document.getElementById('tab-record');
    const tabUpload = document.getElementById('tab-upload');
    const paneRecord = document.getElementById('pane-record');
    const paneUpload = document.getElementById('pane-upload');

    tabRecord.addEventListener('click', () => {
      tabRecord.classList.add('active');
      tabUpload.classList.remove('active');
      paneRecord.classList.add('active');
      paneUpload.classList.remove('active');
      this.ui.resizeCanvas();
    });

    tabUpload.addEventListener('click', () => {
      tabUpload.classList.add('active');
      tabRecord.classList.remove('active');
      paneUpload.classList.add('active');
      paneRecord.classList.remove('active');
    });

    // 2. Settings Modal Events
    document.getElementById('settings-btn').addEventListener('click', () => this.ui.showSettings(this.settings));
    document.getElementById('close-settings-btn').addEventListener('click', () => this.ui.hideSettings());
    this.ui.engineSelect.addEventListener('change', (e) => this.ui.toggleAPIKeyFields(e.target.value));
    
    document.getElementById('settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const newSettings = {
        engine: this.ui.engineSelect.value,
        geminiKey: document.getElementById('gemini-key-input').value,
        geminiModel: document.getElementById('gemini-model-select').value,
        openaiKey: document.getElementById('openai-key-input').value
      };
      saveSettings(newSettings);
      this.settings = newSettings;
      this.updateEngineHeaderLabel();
      this.ui.hideSettings();
    });

    // 3. Audio Recording Events
    const recordBtn = document.getElementById('record-btn');
    const pauseBtn = document.getElementById('pause-record-btn');

    recordBtn.addEventListener('click', async () => {
      if (this.audioEngine.isRecording) {
        // Stop recording
        this.stopRecordingFlow();
      } else {
        // Start recording
        await this.startRecordingFlow();
      }
    });

    pauseBtn.addEventListener('click', () => {
      if (this.audioEngine.isPaused) {
        this.audioEngine.resumeRecording();
        pauseBtn.querySelector('span').textContent = 'Pause';
        recordBtn.querySelector('span').textContent = 'Recording...';
        recordBtn.classList.add('recording');
        if (this.settings.engine === 'webspeech') {
          this.speechRecognizer.start((seg) => this.onWebspeechSegment(seg));
        }
      } else {
        this.audioEngine.pauseRecording();
        pauseBtn.querySelector('span').textContent = 'Resume';
        recordBtn.querySelector('span').textContent = 'Paused';
        recordBtn.classList.remove('recording');
        if (this.settings.engine === 'webspeech') {
          this.speechRecognizer.stop();
        }
      }
    });

    // 4. File Drop & Upload Zone Events
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const selectFileBtn = document.querySelector('.select-file-btn');

    selectFileBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        this.handleUploadFile(e.target.files[0]);
      }
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer.files.length > 0) {
        this.handleUploadFile(e.dataTransfer.files[0]);
      }
    });

    // 5. Audio Player Track & Playback Events
    this.ui.playerPlayBtn.addEventListener('click', () => {
      if (this.isPlaying) {
        this.pauseAudioPlayback();
      } else {
        this.startAudioPlayback();
      }
    });

    this.ui.playerTrack.addEventListener('click', (e) => {
      if (!this.activeSession.audioBlob) return;
      const rect = this.ui.playerTrack.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const percent = clickX / rect.width;
      const seekTime = percent * this.audioElement.duration;
      this.audioElement.currentTime = seekTime;
      this.ui.updatePlayerProgress(seekTime, this.audioElement.duration);
    });

    this.ui.playerSpeed.addEventListener('change', (e) => {
      this.audioElement.playbackRate = parseFloat(e.target.value);
    });

    this.audioElement.addEventListener('timeupdate', () => {
      this.ui.updatePlayerProgress(this.audioElement.currentTime, this.audioElement.duration);
      this.ui.highlightActiveSegment(this.audioElement.currentTime);
    });

    this.audioElement.addEventListener('ended', () => {
      this.isPlaying = false;
      this.ui.setPlayerPlayState(false);
    });

    // 6. Export / Delete Sessions Events
    document.getElementById('btn-export-txt').addEventListener('click', () => this.exportTranscriptAsTXT());
    document.getElementById('btn-export-srt').addEventListener('click', () => this.exportTranscriptAsSRT());
    document.getElementById('btn-delete-session').addEventListener('click', () => this.deleteActiveSession());

    // 7. Search Input filter
    document.getElementById('search-input').addEventListener('input', (e) => {
      this.filterHistoryList(e.target.value);
    });

    // 8. AI Analysis Copilot Events
    document.getElementById('ai-btn-summary').addEventListener('click', () => this.runAICopilotPrompt('Summary'));
    document.getElementById('ai-btn-action-items').addEventListener('click', () => this.runAICopilotPrompt('ActionItems'));
    document.getElementById('ai-btn-translate').addEventListener('click', () => this.runAICopilotPrompt('Translate'));
    
    document.getElementById('close-copilot-btn').addEventListener('click', () => this.ui.hideCopilot());
    
    document.getElementById('copilot-send-btn').addEventListener('click', () => this.sendCustomCopilotMessage());
    document.getElementById('copilot-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendCustomCopilotMessage();
      }
    });
  }

  // Recording Execution flows
  async startRecordingFlow() {
    try {
      this.pauseAudioPlayback(); // Stop any audio currently playing
      await this.audioEngine.startRecording((secs) => this.ui.updateTimer(secs));
      
      const recordBtn = document.getElementById('record-btn');
      const pauseBtn = document.getElementById('pause-record-btn');
      
      recordBtn.querySelector('span').textContent = 'Recording (Stop)';
      recordBtn.classList.add('recording');
      pauseBtn.disabled = false;
      pauseBtn.querySelector('span').textContent = 'Pause';
      
      this.ui.resizeCanvas();
      this.startVisualizerLoop();

      // If Native browser speech engine is active, spin it up
      if (this.settings.engine === 'webspeech') {
        this.activeSession.transcript = [];
        this.speechRecognizer.start((seg) => this.onWebspeechSegment(seg));
      }
    } catch (e) {
      alert(`Microphone initialization failed: ${e.message}`);
      console.error(e);
    }
  }

  onWebspeechSegment(segments) {
    this.activeSession.transcript = segments;
    this.ui.renderTranscript(
      this.activeSession.transcript,
      (time) => this.seekAudio(time),
      (idx, text) => this.onSegmentEdit(idx, text)
    );
  }

  startVisualizerLoop() {
    const draw = () => {
      if (!this.audioEngine.isRecording) return;
      this.visualizerAnimationId = requestAnimationFrame(draw);
      const data = this.audioEngine.getVisualizerData();
      if (data) {
        this.ui.drawWaveform(data);
      }
    };
    draw();
  }

  async stopRecordingFlow() {
    const recordBtn = document.getElementById('record-btn');
    const pauseBtn = document.getElementById('pause-record-btn');
    
    recordBtn.querySelector('span').textContent = 'Start Recording';
    recordBtn.classList.remove('recording');
    pauseBtn.disabled = true;
    pauseBtn.querySelector('span').textContent = 'Pause';

    cancelAnimationFrame(this.visualizerAnimationId);
    this.ui.clearCanvas();
    this.ui.updateTimer(0);

    // Stop Native Speech Recognition if running
    if (this.settings.engine === 'webspeech') {
      this.speechRecognizer.stop();
    }

    const recResult = await this.audioEngine.stopRecording();
    if (!recResult) return;

    // Build active session properties
    this.activeSession.id = 'session_' + Date.now();
    this.activeSession.title = `Voice Dictation ${new Date().toLocaleTimeString()}`;
    this.activeSession.date = new Date().toISOString();
    this.activeSession.duration = recResult.duration;
    this.activeSession.audioBlob = recResult.blob;
    this.activeSession.summary = '';
    this.activeSession.actionItems = '';

    // Update active visual headers
    document.getElementById('active-session-title').textContent = this.activeSession.title;
    document.getElementById('active-session-date').textContent = new Date(this.activeSession.date).toLocaleString();

    // Prepare audio element
    const audioUrl = URL.createObjectURL(recResult.blob);
    this.audioElement.src = audioUrl;
    this.ui.showPlayer(recResult.duration);

    // Run remote transcription engine if selected (WebSpeech transcripts are already populated inline)
    if (this.settings.engine !== 'webspeech') {
      await this.runCloudTranscription(recResult.blob, this.activeSession.title);
    } else {
      // For web speech API, save session immediately
      await this.saveActiveSession();
    }
  }

  // Drag and Drop file handler
  async handleUploadFile(file) {
    if (!file.type.startsWith('audio/')) {
      alert('Only audio files are supported.');
      return;
    }

    this.pauseAudioPlayback();

    // Load file into temporary HTML Audio element to read duration
    const audioUrl = URL.createObjectURL(file);
    const tempAudio = new Audio(audioUrl);
    
    tempAudio.addEventListener('loadedmetadata', async () => {
      const duration = tempAudio.duration;

      this.activeSession.id = 'session_' + Date.now();
      this.activeSession.title = file.name;
      this.activeSession.date = new Date().toISOString();
      this.activeSession.duration = duration;
      this.activeSession.audioBlob = file;
      this.activeSession.transcript = [];
      this.activeSession.summary = '';
      this.activeSession.actionItems = '';

      document.getElementById('active-session-title').textContent = this.activeSession.title;
      document.getElementById('active-session-date').textContent = new Date(this.activeSession.date).toLocaleString();

      this.audioElement.src = audioUrl;
      this.ui.showPlayer(duration);

      // Trigger Cloud AI transcription since native speech API doesn't support pre-recorded file uploads
      if (this.settings.engine === 'webspeech') {
        alert('Web Speech API only supports real-time microphone recording. Switching engine to Gemini API for file transcription.');
        this.settings.engine = 'gemini';
        this.updateEngineHeaderLabel();
      }

      await this.runCloudTranscription(file, file.name);
    });
  }

  // Cloud API Pipeline Orchestrator
  async runCloudTranscription(audioBlob, name) {
    this.ui.transcriptBody.innerHTML = `
      <div class="empty-state">
        <i data-lucide="loader" class="animate-spin" style="animation: spin 1s linear infinite;"></i>
        <p id="transcription-status-txt">Uploading audio file...</p>
      </div>
    `;
    lucide.createIcons();

    const updateStatus = (msg) => {
      const txt = document.getElementById('transcription-status-txt');
      if (txt) txt.textContent = msg;
    };

    try {
      let segments = [];
      if (this.settings.engine === 'gemini') {
        segments = await transcribeWithGemini(audioBlob, name, updateStatus);
      } else if (this.settings.engine === 'openai') {
        segments = await transcribeWithOpenAI(audioBlob, name, updateStatus);
      }

      this.activeSession.transcript = segments;
      this.ui.renderTranscript(
        segments,
        (time) => this.seekAudio(time),
        (idx, text) => this.onSegmentEdit(idx, text)
      );

      // Save to IndexedDB
      await this.saveActiveSession();
      
      // Auto-open AI Copilot sidepanel on successful Cloud AI transcription
      this.ui.showCopilot();
      this.ui.clearChat();
      this.ui.appendChatMessage('assistant', 'Transcription complete! I have loaded your dictation details. Choose a preset above or ask me anything.');

    } catch (e) {
      this.ui.transcriptBody.innerHTML = `
        <div class="empty-state">
          <i data-lucide="alert-triangle" style="color: var(--accent-danger);"></i>
          <p>Transcription failed.</p>
          <span style="font-size: 11px; color: var(--text-dark); margin-top: 5px;">${e.message}</span>
        </div>
      `;
      lucide.createIcons();
    }
  }

  // Edit segment in-place
  async onSegmentEdit(idx, text) {
    if (this.activeSession.transcript[idx]) {
      this.activeSession.transcript[idx].text = text;
      await this.saveActiveSession();
    }
  }

  // Session persistence
  async saveActiveSession() {
    if (!this.activeSession.id) return;
    try {
      await saveTranscript({
        id: this.activeSession.id,
        title: this.activeSession.title,
        date: this.activeSession.date,
        duration: this.activeSession.duration,
        transcript: this.activeSession.transcript,
        audioBlob: this.activeSession.audioBlob,
        summary: this.activeSession.summary,
        actionItems: this.activeSession.actionItems
      });
      await this.loadHistoryList();
    } catch (e) {
      console.error('Failed to save session:', e);
    }
  }

  // Session retrieval
  async loadSession(id) {
    try {
      this.pauseAudioPlayback();
      const rec = await getTranscript(id);
      if (!rec) return;

      this.activeSession = rec;

      document.getElementById('active-session-title').textContent = rec.title;
      document.getElementById('active-session-date').textContent = new Date(rec.date).toLocaleString();

      // Load player
      if (rec.audioBlob) {
        const audioUrl = URL.createObjectURL(rec.audioBlob);
        this.audioElement.src = audioUrl;
        this.ui.showPlayer(rec.duration);
      } else {
        this.ui.hidePlayer();
      }

      // Render segments
      this.ui.renderTranscript(
        rec.transcript,
        (time) => this.seekAudio(time),
        (idx, text) => this.onSegmentEdit(idx, text)
      );

      // Render history list to select correct active class
      await this.loadHistoryList();

      // Load AI analysis details if copilot is open
      this.ui.clearChat();
      if (rec.summary || rec.actionItems) {
        this.ui.showCopilot();
        if (rec.summary) {
          this.ui.appendChatMessage('assistant', `**Here is the meeting summary:**\n\n${rec.summary}`);
        }
        if (rec.actionItems) {
          this.ui.appendChatMessage('assistant', `**Action Items:**\n\n${rec.actionItems}`);
        }
      } else {
        this.ui.appendChatMessage('assistant', 'Let\'s analyze this transcript. Click one of the analysis presets or ask me details.');
      }

    } catch (e) {
      console.error('Failed to load session:', e);
    }
  }

  async deleteActiveSession() {
    if (!this.activeSession.id) return;
    if (confirm('Are you sure you want to delete this transcription session?')) {
      this.pauseAudioPlayback();
      try {
        await deleteTranscript(this.activeSession.id);
        
        // Reset state
        this.activeSession = {
          id: null,
          title: 'New Dictation Session',
          date: new Date().toISOString(),
          duration: 0,
          transcript: [],
          audioBlob: null,
          summary: '',
          actionItems: ''
        };
        
        document.getElementById('active-session-title').textContent = this.activeSession.title;
        document.getElementById('active-session-date').textContent = 'Ready to capture';
        this.ui.hidePlayer();
        this.ui.hideCopilot();
        this.ui.transcriptBody.innerHTML = `
          <div class="empty-state">
            <i data-lucide="edit-3"></i>
            <p>Ready to transcribe. Click Record or Upload an audio file.</p>
          </div>
        `;
        lucide.createIcons();

        await this.loadHistoryList();
      } catch (e) {
        console.error('Failed to delete session:', e);
      }
    }
  }

  // Audio Playback helpers
  startAudioPlayback() {
    if (!this.activeSession.audioBlob) return;
    this.audioElement.play();
    this.isPlaying = true;
    this.ui.setPlayerPlayState(true);
  }

  pauseAudioPlayback() {
    this.audioElement.pause();
    this.isPlaying = false;
    this.ui.setPlayerPlayState(false);
  }

  seekAudio(seconds) {
    this.audioElement.currentTime = seconds;
    this.ui.updatePlayerProgress(seconds, this.audioElement.duration);
    this.startAudioPlayback();
  }

  // Exporters
  exportTranscriptAsTXT() {
    if (this.activeSession.transcript.length === 0) return;
    
    const textContent = this.activeSession.transcript
      .map(seg => `[${formatTime(seg.start)}] ${seg.speaker || 'Speaker'}: ${seg.text}`)
      .join('\n');
      
    this.downloadFile(textContent, `${this.activeSession.title.replace(/\s+/g, '_')}_transcript.txt`, 'text/plain');
  }

  exportTranscriptAsSRT() {
    if (this.activeSession.transcript.length === 0) return;

    const formatSRTTime = (seconds) => {
      const hrs = Math.floor(seconds / 3600);
      const mins = Math.floor((seconds % 3600) / 60);
      const secs = Math.floor(seconds % 60);
      const ms = Math.floor((seconds % 1) * 1000);
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
    };

    const srtContent = this.activeSession.transcript
      .map((seg, idx) => {
        return `${idx + 1}\n${formatSRTTime(seg.start)} --> ${formatSRTTime(seg.end)}\n${seg.text}\n`;
      })
      .join('\n');

    this.downloadFile(srtContent, `${this.activeSession.title.replace(/\s+/g, '_')}_transcript.srt`, 'text/plain');
  }

  downloadFile(content, filename, contentType) {
    const a = document.createElement('a');
    const file = new Blob([content], { type: contentType });
    a.href = URL.createObjectURL(file);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  filterHistoryList(query) {
    const cards = this.ui.historyList.querySelectorAll('.history-card');
    cards.forEach(card => {
      const title = card.querySelector('h4').textContent.toLowerCase();
      if (title.includes(query.toLowerCase())) {
        card.classList.remove('hidden');
      } else {
        card.classList.add('hidden');
      }
    });
  }

  // AI Copilot Actions
  async runAICopilotPrompt(type) {
    if (this.activeSession.transcript.length === 0) {
      alert('Please perform a dictation or upload audio first.');
      return;
    }

    this.ui.showCopilot();

    let systemPrompt = '';
    let statusMsg = '';

    if (type === 'Summary') {
      systemPrompt = 'Generate a detailed, professional summary and summary minutes of the following transcript. Use bullet points for key topics, decisions made, and discussion summaries.';
      statusMsg = 'Generating transcript summary...';
    } else if (type === 'ActionItems') {
      systemPrompt = 'Identify all action items, tasks, assignees (if identifiable), and deadlines from the following transcript. Output them as a checklist.';
      statusMsg = 'Extracting task checklist...';
    } else if (type === 'Translate') {
      systemPrompt = 'Translate the following transcript accurately into fluent, natural Spanish. Maintain paragraph breaks and speaker tags.';
      statusMsg = 'Translating transcript to Spanish...';
    }

    this.ui.appendChatMessage('user', `AI preset command: ${type}`);
    
    // Loading bubble
    const loadingId = 'loading_' + Date.now();
    const loadingMsg = document.createElement('div');
    loadingMsg.className = 'chat-message assistant';
    loadingMsg.id = loadingId;
    loadingMsg.innerHTML = `<i data-lucide="loader" class="animate-spin" style="animation: spin 1s linear infinite; width: 14px; height: 14px;"></i> ${statusMsg}`;
    this.ui.chatHistory.appendChild(loadingMsg);
    lucide.createIcons();
    this.ui.chatHistory.scrollTop = this.ui.chatHistory.scrollHeight;

    try {
      const response = await analyzeTranscriptWithGemini(this.activeSession.transcript, systemPrompt);
      
      // Remove loading bubble
      document.getElementById(loadingId).remove();
      
      this.ui.appendChatMessage('assistant', response);

      // Cache summary/action items if relevant
      if (type === 'Summary') {
        this.activeSession.summary = response;
        await this.saveActiveSession();
      } else if (type === 'ActionItems') {
        this.activeSession.actionItems = response;
        await this.saveActiveSession();
      }
    } catch (e) {
      document.getElementById(loadingId).remove();
      this.ui.appendChatMessage('assistant', `Failed to generate analysis: ${e.message}`);
    }
  }

  async sendCustomCopilotMessage() {
    const input = document.getElementById('copilot-input');
    const query = input.value.trim();
    if (!query) return;

    if (this.activeSession.transcript.length === 0) {
      alert('Please record or load a transcript first.');
      return;
    }

    this.ui.showCopilot();
    this.ui.appendChatMessage('user', query);
    input.value = '';

    const systemPrompt = 'Answer the user\'s question or instruction regarding the transcript below. Be specific and base your response strictly on the text provided.';
    
    // Loading bubble
    const loadingId = 'loading_' + Date.now();
    const loadingMsg = document.createElement('div');
    loadingMsg.className = 'chat-message assistant';
    loadingMsg.id = loadingId;
    loadingMsg.innerHTML = '<i data-lucide="loader" class="animate-spin" style="animation: spin 1s linear infinite; width: 14px; height: 14px;"></i> AI is processing...';
    this.ui.chatHistory.appendChild(loadingMsg);
    lucide.createIcons();
    this.ui.chatHistory.scrollTop = this.ui.chatHistory.scrollHeight;

    try {
      const response = await analyzeTranscriptWithGemini(this.activeSession.transcript, systemPrompt, query);
      document.getElementById(loadingId).remove();
      this.ui.appendChatMessage('assistant', response);
    } catch (e) {
      document.getElementById(loadingId).remove();
      this.ui.appendChatMessage('assistant', `Failed to process message: ${e.message}`);
    }
  }
}

// Start application
document.addEventListener('DOMContentLoaded', () => {
  new App();
});
