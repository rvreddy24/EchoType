/**
 * Manages all DOM interactions, canvas visualizers, audio player elements, and history list.
 */

// Helper to format seconds to MM:SS
export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export class UIManager {
  constructor() {
    this.visualizerCanvas = document.getElementById('visualizer-canvas');
    this.canvasCtx = this.visualizerCanvas ? this.visualizerCanvas.getContext('2d') : null;
    this.timerLbl = document.getElementById('recorder-timer');
    this.historyList = document.getElementById('history-list');
    this.transcriptBody = document.getElementById('transcript-body');
    
    // Player DOM
    this.playerContainer = document.getElementById('player-container');
    this.playerPlayBtn = document.getElementById('player-play-btn');
    this.playerProgress = document.getElementById('player-progress');
    this.playerTime = document.getElementById('player-time');
    this.playerSpeed = document.getElementById('player-speed');
    this.playerTrack = document.querySelector('.player-track');
    
    // AI Copilot DOM
    this.copilotPanel = document.getElementById('copilot-panel');
    this.chatHistory = document.getElementById('copilot-chat-history');
    
    // Settings DOM
    this.settingsModal = document.getElementById('settings-modal');
    this.engineSelect = document.getElementById('engine-select');
    this.geminiKeyGroup = document.getElementById('gemini-key-group');
    this.geminiModelGroup = document.getElementById('gemini-model-group');
    this.openaiKeyGroup = document.getElementById('openai-key-group');
  }

  /**
   * Resizes the canvas to match its bounding container's width
   */
  resizeCanvas() {
    if (this.visualizerCanvas) {
      this.visualizerCanvas.width = this.visualizerCanvas.parentElement.clientWidth;
      this.visualizerCanvas.height = this.visualizerCanvas.parentElement.clientHeight;
    }
  }

  /**
   * Draws a beautiful glowing frequency visualizer wave on the canvas
   * @param {Uint8Array} dataArray - Raw frequency data from Web Audio API Analyser
   */
  drawWaveform(dataArray) {
    if (!this.canvasCtx || !this.visualizerCanvas || !dataArray) return;

    const width = this.visualizerCanvas.width;
    const height = this.visualizerCanvas.height;
    
    this.canvasCtx.clearRect(0, 0, width, height);
    
    // Visual settings
    this.canvasCtx.shadowBlur = 10;
    this.canvasCtx.shadowColor = 'rgba(6, 182, 212, 0.5)'; // Glowing Cyan

    const barWidth = (width / dataArray.length) * 1.5;
    let x = 0;

    for (let i = 0; i < dataArray.length; i++) {
      const percent = dataArray[i] / 255;
      const barHeight = (height * percent) * 0.7;
      const y = (height - barHeight) / 2;

      // Draw custom neon gradient
      const gradient = this.canvasCtx.createLinearGradient(0, y, 0, y + barHeight);
      gradient.addColorStop(0, '#06b6d4'); // Cyan
      gradient.addColorStop(1, '#8b5cf6'); // Purple

      this.canvasCtx.fillStyle = gradient;
      this.canvasCtx.fillRect(x, y, barWidth - 3, barHeight);

      x += barWidth;
    }
  }

  /**
   * Clears the visualizer canvas and resets shadow blurs
   */
  clearCanvas() {
    if (this.canvasCtx && this.visualizerCanvas) {
      this.canvasCtx.clearRect(0, 0, this.visualizerCanvas.width, this.visualizerCanvas.height);
      this.canvasCtx.shadowBlur = 0;
    }
  }

  /**
   * Updates the recording timer
   * @param {number} seconds - Elapsed duration
   */
  updateTimer(seconds) {
    if (this.timerLbl) {
      this.timerLbl.textContent = formatTime(seconds);
    }
  }

  /**
   * Renders the transcript editor segments
   * @param {Array<Object>} segments - Array of segments { start, end, speaker, text }
   * @param {Function} onSegmentClick - Jumps player to specific time
   * @param {Function} onSegmentEdit - Callback fired when a segment is inline edited
   */
  renderTranscript(segments, onSegmentClick, onSegmentEdit) {
    this.transcriptBody.innerHTML = '';

    if (!segments || segments.length === 0) {
      this.transcriptBody.innerHTML = `
        <div class="empty-state">
          <i data-lucide="edit-3"></i>
          <p>No transcription segments found. Make sure your API key is correctly configured.</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    segments.forEach((seg, idx) => {
      const segDiv = document.createElement('div');
      segDiv.className = 'transcript-segment';
      segDiv.dataset.index = idx;
      segDiv.dataset.start = seg.start;
      segDiv.dataset.end = seg.end;

      const speakerLabel = seg.speaker || `Speaker ${idx % 2 === 0 ? '1' : '2'}`;

      segDiv.innerHTML = `
        <div class="segment-header">
          <span class="segment-speaker">${speakerLabel}</span>
          <span class="segment-timestamp"><i data-lucide="play-circle" style="width: 10px; height: 10px; display: inline-block;"></i> ${formatTime(seg.start)}</span>
        </div>
        <textarea class="segment-text" rows="1" aria-label="${speakerLabel} text">${seg.text}</textarea>
      `;

      // Hook click on timestamp to seek player
      segDiv.querySelector('.segment-timestamp').addEventListener('click', () => {
        onSegmentClick(seg.start);
      });

      // Hook edit inside text field
      const txt = segDiv.querySelector('.segment-text');
      
      // Auto-expand textarea height
      const autoResize = (el) => {
        el.style.height = 'auto';
        el.style.height = el.scrollHeight + 'px';
      };
      
      txt.addEventListener('input', () => autoResize(txt));
      txt.addEventListener('blur', () => {
        onSegmentEdit(idx, txt.value);
      });

      this.transcriptBody.appendChild(segDiv);
      autoResize(txt); // Run init resize
    });

    lucide.createIcons();
  }

  /**
   * Highlights the active transcript segment that corresponds to the playing audio
   * @param {number} currentTime - Audio player's current playback position
   */
  highlightActiveSegment(currentTime) {
    const segments = this.transcriptBody.querySelectorAll('.transcript-segment');
    segments.forEach(seg => {
      const start = parseFloat(seg.dataset.start);
      const end = parseFloat(seg.dataset.end);

      if (currentTime >= start && currentTime <= end) {
        if (!seg.classList.contains('active-playing')) {
          seg.classList.add('active-playing');
          // Smooth scroll to segment if not in viewport
          seg.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else {
        seg.classList.remove('active-playing');
      }
    });
  }

  /**
   * Custom Audio Player controls
   */
  showPlayer(duration) {
    this.playerContainer.classList.remove('hidden');
    this.updatePlayerProgress(0, duration);
  }

  hidePlayer() {
    this.playerContainer.classList.add('hidden');
  }

  updatePlayerProgress(current, total) {
    const pct = total > 0 ? (current / total) * 100 : 0;
    this.playerProgress.style.width = `${pct}%`;
    this.playerTime.textContent = `${formatTime(current)} / ${formatTime(total)}`;
  }

  setPlayerPlayState(isPlaying) {
    const icon = this.playerPlayBtn.querySelector('i');
    if (isPlaying) {
      icon.setAttribute('data-lucide', 'pause');
    } else {
      icon.setAttribute('data-lucide', 'play');
    }
    lucide.createIcons();
  }

  /**
   * Renders the local history list sidebar card items
   * @param {Array<Object>} records - Sorted records list from DB
   * @param {string} activeId - Current selected session ID
   * @param {Function} onSelect - Fired when user selects a card
   */
  renderHistory(records, activeId, onSelect) {
    this.historyList.innerHTML = '';

    if (!records || records.length === 0) {
      this.historyList.innerHTML = `
        <div class="empty-state">
          <i data-lucide="history"></i>
          <p>No saved dictations</p>
        </div>
      `;
      lucide.createIcons();
      return;
    }

    records.forEach(rec => {
      const card = document.createElement('div');
      card.className = `history-card ${rec.id === activeId ? 'active' : ''}`;
      
      const formattedDate = new Date(rec.date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      card.innerHTML = `
        <h4>${rec.title}</h4>
        <div class="history-card-meta">
          <span>${formatTime(rec.duration)}</span>
          <span>${formattedDate}</span>
        </div>
      `;

      card.addEventListener('click', () => {
        onSelect(rec.id);
      });

      this.historyList.appendChild(card);
    });
  }

  /**
   * Settings form visibility toggles
   */
  showSettings(settings) {
    this.engineSelect.value = settings.engine;
    document.getElementById('gemini-key-input').value = settings.geminiKey;
    document.getElementById('gemini-model-select').value = settings.geminiModel;
    document.getElementById('openai-key-input').value = settings.openaiKey;

    this.toggleAPIKeyFields(settings.engine);
    this.settingsModal.classList.remove('hidden');
  }

  hideSettings() {
    this.settingsModal.classList.add('hidden');
  }

  toggleAPIKeyFields(engine) {
    if (engine === 'gemini') {
      this.geminiKeyGroup.classList.remove('hidden');
      this.geminiModelGroup.classList.remove('hidden');
      this.openaiKeyGroup.classList.add('hidden');
    } else if (engine === 'openai') {
      this.geminiKeyGroup.classList.add('hidden');
      this.geminiModelGroup.classList.add('hidden');
      this.openaiKeyGroup.classList.remove('hidden');
    } else {
      this.geminiKeyGroup.classList.add('hidden');
      this.geminiModelGroup.classList.add('hidden');
      this.openaiKeyGroup.classList.add('hidden');
    }
  }

  /**
   * AI Copilot interface controls
   */
  showCopilot() {
    document.querySelector('.app-container').classList.add('copilot-active');
    this.copilotPanel.classList.remove('hidden');
  }

  hideCopilot() {
    document.querySelector('.app-container').classList.remove('copilot-active');
    this.copilotPanel.classList.add('hidden');
  }

  appendChatMessage(role, text) {
    const msg = document.createElement('div');
    msg.className = `chat-message ${role}`;
    msg.textContent = text;
    this.chatHistory.appendChild(msg);
    // Smooth scroll chat list to bottom
    this.chatHistory.scrollTop = this.chatHistory.scrollHeight;
  }

  clearChat() {
    this.chatHistory.innerHTML = '';
  }
}
