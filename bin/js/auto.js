// AUTO v2.0 — JARVIS-Style AI Assistant Controller

const BASE = 'http://localhost:8000';

// ── State ──────────────────────────────────────────────
const state = {
  mode: 'standby',
  currentTranscript: [],
  sessions: [],
  ttsEnabled: true,
  wakeEnabled: true,
  mediaRecorder: null,
  audioChunks: [],
  analyser: null,
  animFrame: null,
  idleAnimFrame: null,
  timerInterval: null,
  timerSeconds: 0,
};

// ── DOM ────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const el = {
  bgCanvas:         $('bg-canvas'),
  visCanvas:        $('visualizer-canvas'),
  core:             $('core'),
  coreStatus:       $('core-status'),
  wakeDot:          $('wake-dot'),
  wakeLabel:        $('wake-label'),
  wakeStatus:       $('wake-status'),
  wakeStatusBar:    $('wake-status-bar'),
  transcriptFeed:   $('transcript-feed'),
  feedEmpty:        $('feed-empty'),
  responseArea:     $('response-area'),
  responseEmpty:    $('response-empty'),
  responseContent:  $('response-content'),
  responseLoading:  $('response-loading'),
  chatInput:        $('chat-input'),
  chatSendBtn:      $('chat-send-btn'),
  recordBtn:        $('record-btn'),
  uploadBtn:        $('upload-btn'),
  fileInput:        $('file-input'),
  historyBtn:       $('history-btn'),
  stateMode:        $('state-mode'),
  stateDuration:    $('state-duration'),
  stateWords:       $('state-words'),
  currentTime:      $('current-time'),
  btnSummary:       $('btn-summary'),
  btnActions:       $('btn-actions'),
  btnTranslate:     $('btn-translate'),
  btnExport:        $('btn-export'),
  settingsBtn:      $('settings-btn'),
  wakeToggleBtn:    $('wake-toggle-btn'),
  clearHistoryBtn:  $('clear-history-btn'),
  settingsModal:    $('settings-modal'),
  closeSettingsBtn: $('close-settings-btn'),
  historyModal:     $('history-modal'),
  closeHistoryBtn:  $('close-history-btn'),
  sessionList:      $('session-list'),
  ttsToggle:        $('tts-toggle'),
  ttsSetting:       $('tts-setting'),
  saveSettingsBtn:  $('save-settings-btn'),
  bottomModel:      $('bottom-model'),
  modelLabel:       $('model-label'),
  modelDisplay:     $('model-display'),
  connStatus:       $('conn-status'),
  serverDot:        $('server-dot'),
  consentOverlay:   $('consent-overlay'),
  consentBtn:       $('consent-btn'),
  memoryBankFeed:   $('memory-bank-feed'),
  memoryEmpty:      $('memory-empty'),
  clearMemoriesBtn: $('clear-memories-btn'),
};

// ── Spider Web Background Canvas ────────────────────────
function initBackground() {
  const canvas = el.bgCanvas;
  const ctx = canvas.getContext('2d');
  const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
  resize();
  window.addEventListener('resize', resize);

  // Spider web parameters
  const SPOKES   = 16;         // Number of radial spokes
  const RINGS    = 9;          // Number of concentric rings
  const VIBRATE  = 1.8;        // Max vibration amplitude on strands
  let t = 0;

  function getWebCenter(w, h) {
    return { x: w / 2, y: h / 2 };
  }

  function drawWeb(ctx, w, h, t) {
    const { x: cx, y: cy } = getWebCenter(w, h);
    const maxR = Math.hypot(cx, cy) * 1.05; // reach corners

    ctx.clearRect(0, 0, w, h);

    // ── Radial spokes ──
    for (let s = 0; s < SPOKES; s++) {
      const angle = (s / SPOKES) * Math.PI * 2;
      const ex = cx + maxR * Math.cos(angle);
      const ey = cy + maxR * Math.sin(angle);
      // Vibrate slightly
      const vib = Math.sin(t * 1.8 + s * 1.1) * VIBRATE;
      const midX = (cx + ex) / 2 + Math.cos(angle + Math.PI/2) * vib;
      const midY = (cy + ey) / 2 + Math.sin(angle + Math.PI/2) * vib;

      const distFromCentre = 0; // spokes start at center
      const alpha = 0.18 + 0.10 * Math.sin(t * 0.7 + s * 0.5);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(midX, midY, ex, ey);
      // Alternate red / blue per spoke
      const isBlue = s % 2 === 0;
      ctx.strokeStyle = isBlue
        ? `rgba(23,64,216,${alpha * 0.9})`
        : `rgba(232,0,28,${alpha})`;
      ctx.lineWidth = 0.7;
      ctx.shadowBlur = 0;
      ctx.stroke();
    }

    // ── Concentric rings ──
    for (let ring = 1; ring <= RINGS; ring++) {
      const frac = ring / RINGS;
      const ringR = maxR * frac;
      // Ring alpha — brightest near center, fading at edge
      const baseA = (0.25 - frac * 0.18) * (0.7 + 0.3 * Math.sin(t * 1.1 + ring * 0.7));
      if (baseA < 0.02) continue;

      ctx.beginPath();
      for (let s = 0; s <= SPOKES; s++) {
        const angle = (s / SPOKES) * Math.PI * 2;
        // Vibration: outer rings vibrate more
        const vib = Math.sin(t * 2 + s * 1.3 + ring * 0.8) * VIBRATE * frac;
        const rx = cx + (ringR + vib) * Math.cos(angle);
        const ry = cy + (ringR + vib) * Math.sin(angle);
        s === 0 ? ctx.moveTo(rx, ry) : ctx.lineTo(rx, ry);
      }
      ctx.closePath();

      // Outer rings → red; inner rings → blue/gold
      let color;
      if (ring <= 3)       color = `rgba(255,165,0,${baseA * 1.1})`;   // inner: gold
      else if (ring <= 6)  color = `rgba(232,0,28,${baseA})`;           // mid: red
      else                 color = `rgba(23,64,216,${baseA * 0.8})`;    // outer: blue

      ctx.strokeStyle = color;
      ctx.lineWidth = ring <= 2 ? 1.2 : (ring <= 5 ? 0.8 : 0.5);
      if (ring <= 3) {
        ctx.shadowBlur = 6;
        ctx.shadowColor = 'rgba(255,165,0,0.4)';
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // ── Gold glow at center (arc reactor style) ──
    const pulse = 0.25 + 0.12 * Math.sin(t * 1.5);
    const cGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
    cGrad.addColorStop(0,   `rgba(255,200,0,${pulse})`);
    cGrad.addColorStop(0.4, `rgba(232,0,28,${pulse * 0.35})`);
    cGrad.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(cx, cy, 60, 0, Math.PI * 2);
    ctx.fillStyle = cGrad;
    ctx.fill();
  }

  function frame() {
    t += 0.008;
    drawWeb(ctx, canvas.width, canvas.height, t);
    requestAnimationFrame(frame);
  }
  frame();
}

// ── Web threads overlay canvas (slower, decorative) ───
function initWebOverlay() {
  const canvas = document.getElementById('web-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
  resize();
  window.addEventListener('resize', resize);

  // Shoot web threads from corners
  const anchors = [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }
  ];
  let t = 0;

  function frame() {
    t += 0.004;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = canvas.width, h = canvas.height;

    anchors.forEach((a, i) => {
      const ax = a.x * w, ay = a.y * h;
      // Draw 5 threads from each corner
      for (let j = 0; j < 5; j++) {
        const frac = (j + 1) / 6;
        // Endpoint along opposite axis
        const tx = a.x === 0 ? w * frac * 0.5 : w - w * frac * 0.5;
        const ty = a.y === 0 ? h * frac * 0.45 : h - h * frac * 0.45;
        const vib = Math.sin(t * 1.2 + i * 2.1 + j * 0.8) * 6;
        const mx = (ax + tx) / 2 + vib;
        const my = (ay + ty) / 2 + vib;
        const alpha = (0.08 - frac * 0.04) * (0.6 + 0.4 * Math.sin(t + j));

        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.strokeStyle = `rgba(232,0,28,${alpha})`;
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }
      // Gold anchor dot
      const dotPulse = 0.5 + 0.4 * Math.sin(t * 2 + i);
      ctx.beginPath();
      ctx.arc(ax, ay, 3 * dotPulse, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,165,0,${dotPulse * 0.9})`;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#ffa500';
      ctx.fill();
      ctx.shadowBlur = 0;
    });
    requestAnimationFrame(frame);
  }
  frame();
}

// ── Visualizer Canvas ──────────────────────────────────
function initVis() {
  const c = el.visCanvas;
  c.width = 160; c.height = 160;
}

function drawIdle() {
  const c = el.visCanvas, ctx = c.getContext('2d');
  const cx = 80, cy = 80, r = 55, t = Date.now() / 1000;
  ctx.clearRect(0, 0, 160, 160);

  const bars = 64;

  // Layer 1: Spider-Man Red outer web-ring (primary)
  ctx.beginPath();
  for (let i = 0; i <= bars; i++) {
    const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const wave = Math.sin(t * 2.0 + i * 0.3) * 7 + Math.sin(t * 1.0 + i * 0.7) * 4;
    const rr = r + wave;
    const x = cx + rr * Math.cos(ang), y = cy + rr * Math.sin(ang);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(232,0,28,0.70)';
  ctx.lineWidth = 2.5;
  ctx.shadowBlur = 16;
  ctx.shadowColor = '#e8001c';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Layer 2: Spider-Man Blue inner ring
  ctx.beginPath();
  for (let i = 0; i <= bars; i++) {
    const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const wave = Math.sin(t * 2.8 + i * 0.5) * 4 + Math.sin(t * 1.3 + i * 1.0) * 2.5;
    const rr = r - 8 + wave;
    const x = cx + rr * Math.cos(ang), y = cy + rr * Math.sin(ang);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(23,64,216,0.50)';
  ctx.lineWidth = 1.2;
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#1740d8';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Mini web spokes inside the core (6 spokes)
  for (let s = 0; s < 6; s++) {
    const ang = (s / 6) * Math.PI * 2;
    const vib = Math.sin(t * 1.5 + s * 1.1) * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (r - 14 + vib) * Math.cos(ang), cy + (r - 14 + vib) * Math.sin(ang));
    ctx.strokeStyle = `rgba(255,165,0,${0.20 + 0.10 * Math.sin(t + s)})`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // Gold center dot pulse
  const pulse = 0.4 + 0.3 * Math.sin(t * 2.5);
  const cGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 10);
  cGrad.addColorStop(0, `rgba(255,200,0,${pulse})`);
  cGrad.addColorStop(1, 'rgba(232,0,0,0)');
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fillStyle = cGrad;
  ctx.fill();
}

function drawActive(analyser) {
  const c = el.visCanvas, ctx = c.getContext('2d');
  const cx = 80, cy = 80, r = 52;
  const buf = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(buf);
  ctx.clearRect(0, 0, 160, 160);
  const bars = 64, step = Math.floor(buf.length / bars);

  // Draw bars with glow
  for (let i = 0; i < bars; i++) {
    const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const v = buf[i * step] / 255;
    const len = v * 44 + 5;
    const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
    const x2 = cx + (r + len) * Math.cos(ang), y2 = cy + (r + len) * Math.sin(ang);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    // Shifts from Iron Man gold (low) → Spider-Man red (high) as volume increases
    const hueShift = v < 0.5
      ? `rgba(255,${Math.round(165 - v * 2 * 100)},0,${0.5 + v * 0.5})`     // gold → orange
      : `rgba(255,${Math.round(65 - (v-0.5)*2*65)},0,${0.5 + v * 0.5})`;   // orange → red
    ctx.strokeStyle = hueShift;
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = v > 0.4 ? 10 : 0;
    ctx.shadowColor = v > 0.6 ? 'rgba(232,0,28,0.9)' : 'rgba(255,165,0,0.9)';
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Center glow dot — Iron Man arc reactor gold
  const avgV = buf.reduce((a, b) => a + b, 0) / buf.length / 255;
  const cGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 18 + avgV * 12);
  cGrad.addColorStop(0, `rgba(255,${Math.round(165 + avgV * 90)},0,${0.4 + avgV * 0.4})`);
  cGrad.addColorStop(0.6, `rgba(255,80,0,${0.15 + avgV * 0.2})`);
  cGrad.addColorStop(1, 'rgba(255,0,0,0)');
  ctx.beginPath();
  ctx.arc(cx, cy, 18 + avgV * 12, 0, Math.PI * 2);
  ctx.fillStyle = cGrad;
  ctx.fill();
}

function startIdleLoop() {
  function loop() {
    if (state.mode !== 'recording') drawIdle();
    state.idleAnimFrame = requestAnimationFrame(loop);
  }
  loop();
}

// ── Clock ──────────────────────────────────────────────
function updateClock() {
  el.currentTime.textContent = new Date().toTimeString().slice(0, 8);
}
setInterval(updateClock, 1000);
updateClock();

// ── Mode ───────────────────────────────────────────────
function setMode(mode) {
  state.mode = mode;
  el.core.className = 'core';
  el.wakeDot.className = 'wake-dot';
  el.wakeStatus.className = 'wake-status';

  const cfg = {
    standby:    { status:'STANDBY',    sm:'WAKE WORD',  dot:'',          wake:'',          label: state.wakeEnabled ? 'SAY "AUTO" TO ACTIVATE' : 'WAKE WORD DISABLED' },
    activated:  { status:'ACTIVATED',  sm:'ACTIVATED',  dot:'pulse',     wake:'activated', label:'✦ WAKE WORD DETECTED' },
    recording:  { status:'RECORDING',  sm:'RECORDING',  dot:'recording', wake:'',          label:'● RECORDING...' },
    processing: { status:'PROCESSING', sm:'PROCESSING', dot:'',          wake:'',          label:'◎ PROCESSING...' },
    responding: { status:'RESPONDING', sm:'RESPONDING', dot:'pulse',     wake:'activated', label:'▶ AUTO RESPONDING' },
  }[mode] || { status:'STANDBY', sm:'STANDBY', dot:'', wake:'', label:'STANDBY' };

  el.coreStatus.textContent  = cfg.status;
  el.stateMode.textContent   = cfg.sm;
  el.wakeLabel.textContent   = cfg.label;
  if (cfg.dot)  el.wakeDot.classList.add(cfg.dot);
  if (cfg.wake) el.wakeStatus.classList.add(cfg.wake);

  if (mode === 'activated' || mode === 'responding') el.core.classList.add('active');
  if (mode === 'recording')  el.core.classList.add('recording');
  if (mode === 'processing') el.core.classList.add('processing');

  if (mode === 'recording') el.recordBtn.classList.add('active');
  else el.recordBtn.classList.remove('active');
}

// ── Timer ──────────────────────────────────────────────
function startTimer() {
  state.timerSeconds = 0;
  clearInterval(state.timerInterval);
  state.timerInterval = setInterval(() => {
    state.timerSeconds++;
    const m = String(Math.floor(state.timerSeconds / 60)).padStart(2,'0');
    const s = String(state.timerSeconds % 60).padStart(2,'0');
    el.stateDuration.textContent = `${m}:${s}`;
  }, 1000);
}
function stopTimer() { clearInterval(state.timerInterval); }

// ── Recording ──────────────────────────────────────────
async function startRecording() {
  if (state.mode === 'recording') return;
  
  // Reset UI stats
  el.stateWords.textContent = '0';
  el.stateDuration.textContent = '00:00';

  // Play start audio chime on backend
  try {
    fetch(`${BASE}/play-sound`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sound: 'start' })
    });
  } catch(e) {}

  // Temporarily disable wake word to avoid mic sharing hardware contention
  try {
    await fetch(`${BASE}/wake-toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false })
    });
  } catch(e) {}

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const audioCtx = new AudioContext();
    const src = audioCtx.createMediaStreamSource(stream);
    state.analyser = audioCtx.createAnalyser();
    state.analyser.fftSize = 256;
    src.connect(state.analyser);
    state.audioChunks = [];
    const opts = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? { mimeType: 'audio/webm;codecs=opus' }
      : {};
    state.mediaRecorder = new MediaRecorder(stream, opts);
    state.mediaRecorder.ondataavailable = e => { if (e.data.size > 0) state.audioChunks.push(e.data); };
    state.mediaRecorder.onstop = handleStop;
    state.mediaRecorder.start(100);
    setMode('recording');
    startTimer();

    // Silence detection state
    state.silenceStart = null;
    state.hasSpoken = false;
    const timeData = new Float32Array(state.analyser.fftSize);

    // Visualizer loop
    function visLoop() {
      if (state.mode === 'recording' && state.analyser) {
        drawActive(state.analyser);

        // Automatic silence detection
        state.analyser.getFloatTimeDomainData(timeData);
        let sum = 0;
        for (let i = 0; i < timeData.length; i++) {
          sum += timeData[i] * timeData[i];
        }
        const rms = Math.sqrt(sum / timeData.length);

        // Threshold: 0.003
        const speechThreshold = 0.003;
        const now = Date.now();

        if (rms > speechThreshold) {
          state.hasSpoken = true;
          state.silenceStart = null;
        } else if (state.hasSpoken) {
          if (!state.silenceStart) {
            state.silenceStart = now;
          } else if (now - state.silenceStart > 1800) { // 1.8 seconds of silence
            console.log("Silence detected, stopping recording automatically.");
            stopRecording();
            return;
          }
        } else {
          // If no speech is detected for 5 seconds, automatically stop
          if (!state.silenceStart) {
            state.silenceStart = now;
          } else if (now - state.silenceStart > 5000) {
            console.log("No speech detected, stopping recording.");
            stopRecording();
            return;
          }
        }
      }
      if (state.mode === 'recording') state.animFrame = requestAnimationFrame(visLoop);
    }
    visLoop();
  } catch (err) {
    showResponse(`⚠ Microphone access denied: ${err.message}`);
    // Play error sound on backend
    try {
      fetch(`${BASE}/play-sound`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sound: 'error' })
      });
    } catch(e) {}
    // Re-enable wake word on failure
    try {
      await fetch(`${BASE}/wake-toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: state.wakeEnabled })
      });
    } catch(e) {}
  }
}

async function stopRecording() {
  if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
    state.mediaRecorder.stop();
    state.mediaRecorder.stream.getTracks().forEach(t => t.stop());
  }
  stopTimer();
  state.analyser = null;
  cancelAnimationFrame(state.animFrame);
  setMode('processing');

  // Play success audio chime on backend
  try {
    fetch(`${BASE}/play-sound`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sound: 'success' })
    });
  } catch(e) {}

  // Re-enable wake word on stop
  try {
    await fetch(`${BASE}/wake-toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: state.wakeEnabled })
    });
  } catch(e) {}
}

async function handleStop() {
  const mimeType = state.mediaRecorder?.mimeType || 'audio/webm';
  const blob = new Blob(state.audioChunks, { type: mimeType });
  try {
    const wavBlob = await convertToWav16k(blob);
    await processAudio(wavBlob, 'audio/wav');
  } catch (err) {
    showResponse(`⚠ Audio conversion error: ${err.message}`);
  }
}

// ── Process Audio ──────────────────────────────────────
async function processAudio(blob, mimeType) {
  setMode('processing');
  try {
    const resp = await fetch(`${BASE}/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': mimeType || 'audio/wav' },
      body: blob
    });
    if (!resp.ok) throw new Error(`Transcribe HTTP ${resp.status}`);
    const segments = await resp.json();
    if (!segments?.length) {
      setMode('standby');
      return;
    }
    state.currentTranscript = segments;
    const fullText = segments.map(s => s.text).join(' ').trim();
    el.stateWords.textContent = fullText.split(/\s+/).filter(Boolean).length;
    addTranscriptItem(fullText, new Date().toLocaleTimeString());
    await sendToAI(fullText, segments);
  } catch (err) {
    setMode('standby');
    showResponse(`⚠ Error: ${err.message}`);
  }
}

// ── Audio Format Conversion (WebM -> WAV 16kHz Mono) ─────
async function convertToWav16k(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
  
  // Resample to 16000Hz mono using OfflineAudioContext
  const offlineCtx = new OfflineAudioContext(1, audioBuffer.duration * 16000, 16000);
  const bufferSource = offlineCtx.createBufferSource();
  bufferSource.buffer = audioBuffer;
  bufferSource.connect(offlineCtx.destination);
  bufferSource.start();
  
  const resampledBuffer = await offlineCtx.startRendering();
  return bufferToWav(resampledBuffer);
}

function bufferToWav(buffer) {
  const numOfChan = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // raw PCM
  const bitDepth = 16;
  
  let result;
  if (numOfChan === 2) {
    result = interleave(buffer.getChannelData(0), buffer.getChannelData(1));
  } else {
    result = buffer.getChannelData(0);
  }
  
  const bufferArr = new ArrayBuffer(44 + result.length * 2);
  const view = new DataView(bufferArr);
  
  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // file length
  view.setUint32(4, 36 + result.length * 2, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  // format chunk identifier
  writeString(view, 12, 'fmt ');
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw)
  view.setUint16(20, format, true);
  // channel count
  view.setUint16(22, numOfChan, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * numOfChan * (bitDepth / 8), true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, numOfChan * (bitDepth / 8), true);
  // bits per sample
  view.setUint16(34, bitDepth, true);
  // data chunk identifier
  writeString(view, 36, 'data');
  // chunk length
  view.setUint32(40, result.length * 2, true);
  
  // Write PCM audio samples
  floatTo16BitPCM(view, 44, result);
  
  return new Blob([view], { type: 'audio/wav' });
}

function interleave(inputL, inputR) {
  const length = inputL.length + inputR.length;
  const result = new Float32Array(length);
  let index = 0;
  let inputIndex = 0;
  while (index < length) {
    result[index++] = inputL[inputIndex];
    result[index++] = inputR[inputIndex];
    inputIndex++;
  }
  return result;
}

function floatTo16BitPCM(output, offset, input) {
  for (let i = 0; i < input.length; i++, offset += 2) {
    let s = Math.max(-1, Math.min(1, input[i]));
    output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

// ── AI Chat ────────────────────────────────────────────
// ── Speech Synthesis (Neural Server Voice) ───────────────
let currentAudio = null;

function speakNeural(text, callback) {
  if (!state.ttsEnabled) {
    if (callback) callback();
    return;
  }

  // Cancel any ongoing browser/server speech
  window.speechSynthesis.cancel();
  if (currentAudio) {
    try {
      currentAudio.pause();
    } catch(e) {}
    currentAudio = null;
  }

  console.log("Playing neural TTS:", text);
  
  const audio = new Audio(`${BASE}/tts?text=${encodeURIComponent(text)}`);
  currentAudio = audio;

  audio.onended = () => {
    if (currentAudio === audio) currentAudio = null;
    if (callback) callback();
  };

  audio.onerror = (e) => {
    console.warn("Neural TTS playback failed, falling back to browser voice:", e);
    if (currentAudio === audio) currentAudio = null;
    speakBrowser(text, callback);
  };

  audio.play().catch(err => {
    console.warn("Neural TTS play promise rejected, falling back:", err);
    if (currentAudio === audio) currentAudio = null;
    speakBrowser(text, callback);
  });
}

// ── Speech Synthesis (Offline Browser Voice) ─────────────
function speakBrowser(text, callback) {
  if (!state.ttsEnabled) {
    if (callback) callback();
    return;
  }
  
  // Cancel any ongoing speech
  window.speechSynthesis.cancel();
  
  const speak = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 1.05; // Slightly higher pitch for female voice
    
    try {
      const voices = window.speechSynthesis.getVoices();
      const femaleKeywords = ['zira', 'female', 'hazel', 'google us english', 'samantha', 'karen', 'moira', 'tessa', 'veena', 'victoria'];
      const engVoices = voices.filter(v => v.lang.startsWith('en'));
      let selectedVoice = null;
      
      for (const kw of femaleKeywords) {
        selectedVoice = engVoices.find(v => v.name.toLowerCase().includes(kw));
        if (selectedVoice) break;
      }
      
      if (!selectedVoice) {
        for (const kw of femaleKeywords) {
          selectedVoice = voices.find(v => v.name.toLowerCase().includes(kw));
          if (selectedVoice) break;
        }
      }
      
      if (selectedVoice) {
        utterance.voice = selectedVoice;
        console.log("Selected browser TTS voice:", selectedVoice.name);
      } else if (engVoices.length > 0) {
        utterance.voice = engVoices[0];
      }
    } catch (err) {
      console.warn("Could not customize TTS voice:", err);
    }
    
    utterance.onend = () => {
      if (callback) callback();
    };
    utterance.onerror = () => {
      if (callback) callback();
    };
    
    window.speechSynthesis.speak(utterance);
  };

  // Check if voices are loaded (async loading is common on Chrome/Edge startup)
  let voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    console.log("SpeechSynthesis voices not loaded yet, waiting...");
    const checkVoices = setInterval(() => {
      voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        clearInterval(checkVoices);
        speak();
      }
    }, 50);
    // Timeout fallback after 500ms
    setTimeout(() => {
      clearInterval(checkVoices);
      if (window.speechSynthesis.speaking) return;
      speak();
    }, 500);
  } else {
    speak();
  }
}

// ── AI Chat ────────────────────────────────────────────
async function sendToAI(userText, transcriptSegments, systemPrompt) {
  setMode('processing');
  showLoading(true);
  try {
    // Send tts_enabled: false so the backend doesn't speak in parallel
    const resp = await fetch(`${BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: transcriptSegments || state.currentTranscript,
        query: userText,
        systemPrompt: systemPrompt || 'You are AUTO, a friendly, warm voice assistant. When replying, speak like a real human in a lively, natural conversation (never like a formal book reading a script). Keep your responses extremely short, warm, and highly conversational. Use natural speaking transitions (like "Oh!", "Let\'s see...", "Right,", "Well,") and contractions (e.g. I\'m, let\'s, you\'re). Use commas, dashes, and question marks to force the text-to-speech engine to introduce natural pauses and vocal inflections. Avoid lists, markdown formatting, or bullet points completely.',
        tts_enabled: false
      })
    });
    if (!resp.ok) throw new Error(`Chat HTTP ${resp.status}`);
    const data = await resp.json();
    const answer = data.response || data.error || 'No response.';
    showLoading(false);
    setMode('responding');
    await typewriterShow(answer);
    saveSession(userText, state.currentTranscript, answer);

    // Check if the user told the assistant to sleep/stop
    const textLower = userText.toLowerCase().trim();
    if (textLower.includes('sleep') || textLower.includes('go to sleep') || textLower.includes('stop listening')) {
      state.continuousMode = false;
      setMode('standby');
      speakNeural("Going to standby. Say auto to activate me again.", async () => {
        // Re-enable wake word on backend
        try {
          await fetch(`${BASE}/wake-toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: true })
          });
        } catch(e) {}
      });
      return;
    }

    // Speak response locally in browser, then handle loop restart
    speakNeural(answer, () => {
      if (state.continuousMode) {
        console.log("Speech complete. Restarting continuous listening loop...");
        setTimeout(() => {
          if (state.continuousMode) startRecording();
        }, 300);
      } else {
        setTimeout(() => setMode('standby'), 1000);
      }
    });
  } catch (err) {
    showLoading(false);
    setMode('standby');
    showResponse(`⚠ AI Error: ${err.message}`);
  }
}

// ── Response Display ───────────────────────────────────
function showLoading(show) {
  el.responseEmpty.classList.add('hidden');
  el.responseContent.classList.add('hidden');
  el.responseLoading.classList.toggle('hidden', !show);
}

function showResponse(text) {
  el.responseEmpty.classList.add('hidden');
  el.responseLoading.classList.add('hidden');
  el.responseContent.classList.remove('hidden');
  el.responseContent.textContent = text;
}

async function typewriterShow(text) {
  el.responseEmpty.classList.add('hidden');
  el.responseLoading.classList.add('hidden');
  el.responseContent.classList.remove('hidden');
  el.responseContent.innerHTML = '';
  const cursor = document.createElement('span');
  cursor.className = 'typewriter-cursor';
  el.responseContent.appendChild(cursor);
  for (let i = 0; i < text.length; i++) {
    const s = document.createElement('span');
    s.textContent = text[i];
    el.responseContent.insertBefore(s, cursor);
    el.responseArea.scrollTop = el.responseArea.scrollHeight;
    await sleep(15 + Math.random() * 8);
  }
  cursor.remove();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Transcript Feed ────────────────────────────────────
function addTranscriptItem(text, time) {
  el.feedEmpty.classList.add('hidden');
  el.transcriptFeed.querySelectorAll('.feed-item').forEach(i => i.classList.remove('active'));
  const item = document.createElement('div');
  item.className = 'feed-item active';
  item.innerHTML = `<div class="feed-item-time">${time}</div><div class="feed-item-text">${esc(text)}</div>`;
  item.addEventListener('click', () => {
    el.transcriptFeed.querySelectorAll('.feed-item').forEach(i => i.classList.remove('active'));
    item.classList.add('active');
  });
  el.transcriptFeed.appendChild(item);
  el.transcriptFeed.scrollTop = el.transcriptFeed.scrollHeight;
}

const esc = t => t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// ── Sessions ───────────────────────────────────────────
function saveSession(userText, transcript, response) {
  state.sessions.unshift({ id: Date.now(), date: new Date().toLocaleString(), userText, transcript, response });
  try { localStorage.setItem('auto_sessions', JSON.stringify(state.sessions.slice(0, 50))); } catch(e) {}
}

function loadSessions() {
  try { const s = localStorage.getItem('auto_sessions'); if (s) state.sessions = JSON.parse(s); } catch(e) {}
}

function renderSessionList() {
  el.sessionList.innerHTML = '';
  if (!state.sessions.length) {
    el.sessionList.innerHTML = '<p style="color:var(--text-dim);font-size:12px;text-align:center;padding:20px">No sessions yet</p>';
    return;
  }
  state.sessions.forEach(sess => {
    const div = document.createElement('div');
    div.className = 'session-item';
    div.innerHTML = `<div class="session-item-date">${sess.date}</div><div class="session-item-preview">${esc(sess.userText.slice(0,100))}${sess.userText.length > 100 ? '...' : ''}</div>`;
    div.addEventListener('click', () => {
      state.currentTranscript = sess.transcript;
      el.stateWords.textContent = sess.userText.split(/\s+/).length;
      showResponse(sess.response);
      // Repopulate feed
      el.feedEmpty.classList.add('hidden');
      addTranscriptItem(sess.userText, sess.date);
      el.historyModal.classList.add('hidden');
    });
    el.sessionList.appendChild(div);
  });
}

// ── Memory Bank ────────────────────────────────────────
async function fetchMemories() {
  try {
    const res = await fetch(`${BASE}/memories`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    updateMemoryUI(data.memories);
  } catch (err) {
    console.warn("Failed to fetch memories:", err);
  }
}

function updateMemoryUI(memories) {
  const feed = el.memoryBankFeed;
  if (!feed) return;
  
  feed.innerHTML = '';
  
  if (!memories || memories.length === 0) {
    feed.innerHTML = `
      <div class="feed-empty" id="memory-empty">
        <i data-lucide="brain"></i>
        <p>Memory is empty.<br>AUTO learns as you chat.</p>
      </div>
    `;
  } else {
    memories.forEach(m => {
      const item = document.createElement('div');
      item.className = 'memory-item';
      item.textContent = m;
      feed.appendChild(item);
    });
  }
  
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function clearMemories() {
  if (!confirm("Are you sure you want to clear AUTO's memory bank? This will delete all saved facts and preferences.")) return;
  try {
    const res = await fetch(`${BASE}/clear-memories`, { method: 'POST' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    updateMemoryUI(data.memories);
  } catch (err) {
    console.warn("Failed to clear memories:", err);
  }
}

// ── SSE from backend ───────────────────────────────────
function connectSSE() {
  try {
    const src = new EventSource(`${BASE}/events`);
    src.onopen = () => {
      if (el.connStatus) { el.connStatus.textContent = 'ONLINE'; el.connStatus.className = 'sys-stat-value status-online'; }
      if (el.serverDot) { el.serverDot.className = 'status-dot online'; }
      if (el.bottomModel) el.bottomModel.textContent = 'ONLINE · qwen2.5:3b';
      if (el.modelLabel) el.modelLabel.textContent = 'qwen2.5:3b';
      if (el.modelDisplay) el.modelDisplay.textContent = 'qwen2.5:3b';
    };
    src.onmessage = e => {
      try {
        const ev = JSON.parse(e.data);
        if (ev.type === 'wake_detected' && state.mode === 'standby' && state.wakeEnabled) {
          setMode('activated');
          state.continuousMode = true; // Enter continuous chat mode
          setTimeout(() => startRecording(), 500);
        } else if (ev.type === 'memories_updated') {
          updateMemoryUI(ev.data.memories);
        }
      } catch(err) {}
    };
    src.onerror = () => {
      if (el.connStatus) { el.connStatus.textContent = 'OFFLINE'; el.connStatus.className = 'sys-stat-value'; }
      if (el.serverDot) { el.serverDot.className = 'status-dot'; }
      if (el.bottomModel) el.bottomModel.textContent = 'OFFLINE · qwen2.5:3b';
      src.close();
      setTimeout(connectSSE, 5000);
    };
  } catch(e) {
    if (el.connStatus) { el.connStatus.textContent = 'OFFLINE'; el.connStatus.className = 'sys-stat-value'; }
    if (el.serverDot) { el.serverDot.className = 'status-dot'; }
    if (el.bottomModel) el.bottomModel.textContent = 'OFFLINE · qwen2.5:3b';
    setTimeout(connectSSE, 5000);
  }
}

// ── Events ─────────────────────────────────────────────
function initEvents() {
  // Record button
  el.recordBtn.addEventListener('click', () => {
    if (state.mode === 'recording') stopRecording();
    else if (state.mode === 'standby' || state.mode === 'responding') startRecording();
  });

  // Core circle click
  el.core.addEventListener('click', () => {
    if (state.mode === 'standby') startRecording();
    else if (state.mode === 'recording') stopRecording();
  });

  // Upload
  el.uploadBtn.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    setMode('processing');
    try {
      const wavBlob = await convertToWav16k(file);
      await processAudio(wavBlob, 'audio/wav');
    } catch (err) {
      showResponse(`⚠ File conversion error: ${err.message}`);
    }
    e.target.value = '';
  });

  // Chat send
  el.chatSendBtn.addEventListener('click', sendChat);
  el.chatInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); }
  });

  // AI buttons
  el.btnSummary.addEventListener('click', () => {
    if (!state.currentTranscript.length) return flash();
    sendToAI('Summarize this transcript with key points and decisions.', state.currentTranscript,
      'You are AUTO. Provide a structured summary with bullet points for key topics, decisions, and next steps.');
  });
  el.btnActions.addEventListener('click', () => {
    if (!state.currentTranscript.length) return flash();
    sendToAI('Extract all action items, tasks, and follow-ups from this transcript.', state.currentTranscript,
      'You are AUTO. List action items as a numbered checklist with owner and deadline if mentioned.');
  });
  el.btnTranslate.addEventListener('click', () => {
    if (!state.currentTranscript.length) return flash();
    sendToAI('Translate this transcript to Spanish.', state.currentTranscript,
      'You are AUTO. Translate accurately to natural Spanish, maintaining speaker tags.');
  });
  el.btnExport.addEventListener('click', exportTranscript);

  // Wake toggle
  el.wakeToggleBtn.addEventListener('click', async () => {
    state.wakeEnabled = !state.wakeEnabled;
    el.wakeStatusBar.textContent = `WAKE WORD: ${state.wakeEnabled ? 'ACTIVE' : 'DISABLED'}`;
    try {
      await fetch(`${BASE}/wake-toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: state.wakeEnabled })
      });
    } catch(e) {}
    setMode('standby');
  });

  // Clear history
  el.clearHistoryBtn.addEventListener('click', () => {
    if (!confirm('Clear all session history?')) return;
    state.sessions = [];
    localStorage.removeItem('auto_sessions');
    el.transcriptFeed.querySelectorAll('.feed-item').forEach(i => i.remove());
    el.feedEmpty.classList.remove('hidden');
    el.responseEmpty.classList.remove('hidden');
    el.responseContent.classList.add('hidden');
    state.currentTranscript = [];
    el.stateWords.textContent = '0';
    el.stateDuration.textContent = '00:00';
  });

  // Clear memories
  if (el.clearMemoriesBtn) {
    el.clearMemoriesBtn.addEventListener('click', clearMemories);
  }

  // History modal
  el.historyBtn.addEventListener('click', () => { renderSessionList(); el.historyModal.classList.remove('hidden'); });
  el.closeHistoryBtn.addEventListener('click', () => el.historyModal.classList.add('hidden'));
  el.historyModal.addEventListener('click', e => { if (e.target === el.historyModal) el.historyModal.classList.add('hidden'); });

  // Settings modal
  el.settingsBtn.addEventListener('click', () => el.settingsModal.classList.remove('hidden'));
  el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
  el.settingsModal.addEventListener('click', e => { if (e.target === el.settingsModal) el.settingsModal.classList.add('hidden'); });
  el.saveSettingsBtn.addEventListener('click', () => {
    state.ttsEnabled = el.ttsSetting.checked;
    el.ttsToggle.checked = state.ttsEnabled;
    localStorage.setItem('auto_tts', state.ttsEnabled);
    el.settingsModal.classList.add('hidden');
  });

  // TTS toggles (keep in sync)
  el.ttsToggle.addEventListener('change', () => {
    state.ttsEnabled = el.ttsToggle.checked;
    el.ttsSetting.checked = state.ttsEnabled;
    localStorage.setItem('auto_tts', state.ttsEnabled);
  });
  el.ttsSetting.addEventListener('change', () => {
    state.ttsEnabled = el.ttsSetting.checked;
    el.ttsToggle.checked = state.ttsEnabled;
    localStorage.setItem('auto_tts', state.ttsEnabled);
  });

  // Right Ctrl hotkey
  document.addEventListener('keydown', e => {
    if (e.code === 'ControlRight') {
      e.preventDefault();
      if (state.mode === 'recording') stopRecording();
      else if (state.mode === 'standby') startRecording();
    }
  });
}

async function sendChat() {
  const text = el.chatInput.value.trim();
  if (!text) return;
  el.chatInput.value = '';
  addTranscriptItem(`[Query] ${text}`, new Date().toLocaleTimeString());
  await sendToAI(text, state.currentTranscript);
}

function flash() {
  el.responseArea.style.boxShadow = '0 0 20px rgba(255,68,102,0.4)';
  el.responseEmpty.classList.remove('hidden');
  el.responseContent.classList.add('hidden');
  setTimeout(() => { el.responseArea.style.boxShadow = ''; }, 800);
}

function exportTranscript() {
  if (!state.currentTranscript.length) { flash(); return; }
  const text = state.currentTranscript.map(s => {
    const m = Math.floor(s.start / 60), sec = Math.floor(s.start % 60);
    return `[${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}] ${s.speaker || 'Speaker'}: ${s.text}`;
  }).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = `AUTO_transcript_${Date.now()}.txt`;
  a.click();
}

// Warm up Audio Context and Microphone stream on first user interaction
let isWarmedUp = false;
async function warmUpAudio() {
  if (isWarmedUp) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Immediately stop the stream tracks so we don't hold the mic active
    stream.getTracks().forEach(track => track.stop());
    isWarmedUp = true;
    console.log("Audio capture warmed up successfully");
  } catch (err) {
    console.warn("Audio warm up failed or denied:", err);
  }
}

// ── Init ───────────────────────────────────────────────
function init() {
  loadSessions();
  fetchMemories();
  initBackground();
  initWebOverlay();
  initVis();
  startIdleLoop();
  initEvents();
  connectSSE();
  setMode('standby');

  // Ensure wake word listener is enabled on backend on page load
  try {
    fetch(`${BASE}/wake-toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true })
    });
  } catch(e) {}

  // Ensure wake word is re-enabled on page unload
  window.addEventListener('beforeunload', () => {
    try {
      fetch(`${BASE}/wake-toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
        keepalive: true
      });
    } catch(e) {}
  });

  // Consent button click to dismiss overlay and warm up audio
  if (el.consentBtn && el.consentOverlay) {
    el.consentBtn.addEventListener('click', async () => {
      await warmUpAudio();
      el.consentOverlay.classList.add('fade-out');
      // Speak greeting if TTS is enabled to confirm audio output consent
      if (state.ttsEnabled) {
        speakNeural("Cognitive link established. Auditory systems online. Welcome back, RV.");
      }
    });
  }

  // Load saved TTS setting
  const savedTts = localStorage.getItem('auto_tts');
  if (savedTts !== null) {
    state.ttsEnabled = savedTts === 'true';
    el.ttsToggle.checked = state.ttsEnabled;
    el.ttsSetting.checked = state.ttsEnabled;
  }

  // Re-render Lucide icons
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', init);
