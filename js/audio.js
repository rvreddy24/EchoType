/**
 * Handles Web Audio API recording, visualizer, and file helpers for the browser.
 */

export class AudioEngine {
  constructor() {
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.audioContext = null;
    this.analyser = null;
    this.dataArray = null;
    this.source = null;
    this.stream = null;
    this.isRecording = false;
    this.isPaused = false;
    this.startTime = 0;
    this.elapsedTime = 0; // in seconds
    this.timerInterval = null;
  }

  /**
   * Request microphone permission and initialize Web Audio context
   */
  async initRecorder() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    // Set up Web Audio API nodes for visualizer
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;
    const bufferLength = this.analyser.frequencyBinCount;
    this.dataArray = new Uint8Array(bufferLength);

    this.source = this.audioContext.createMediaStreamSource(this.stream);
    this.source.connect(this.analyser);
  }

  /**
   * Starts recording audio
   * @param {Function} onTick - Callback for timer ticks (receives elapsed seconds)
   */
  async startRecording(onTick) {
    if (this.isRecording) return;

    if (!this.stream) {
      await this.initRecorder();
    }

    this.audioChunks = [];
    
    // Determine supported MIME types (webm is widely supported in modern Chrome/Firefox)
    let mimeType = 'audio/webm';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'audio/ogg';
    }
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = ''; // Let browser choose
    }

    this.mediaRecorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : {});
    
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    this.mediaRecorder.start(250); // Slice size in ms
    this.isRecording = true;
    this.isPaused = false;

    // Start timer
    this.startTime = Date.now();
    this.elapsedTime = 0;
    this.timerInterval = setInterval(() => {
      if (!this.isPaused) {
        this.elapsedTime = Math.floor((Date.now() - this.startTime) / 1000);
        onTick(this.elapsedTime);
      }
    }, 1000);
  }

  /**
   * Pauses the active recording
   */
  pauseRecording() {
    if (this.mediaRecorder && this.isRecording && !this.isPaused) {
      this.mediaRecorder.pause();
      this.isPaused = true;
      this.pauseTime = Date.now();
    }
  }

  /**
   * Resumes the paused recording
   */
  resumeRecording() {
    if (this.mediaRecorder && this.isRecording && this.isPaused) {
      this.mediaRecorder.resume();
      this.isPaused = false;
      this.startTime += (Date.now() - this.pauseTime); // Adjust start time
    }
  }

  /**
   * Stops the active recording
   * @returns {Promise<{blob: Blob, duration: number}>} - The compiled audio Blob and duration in seconds
   */
  stopRecording() {
    return new Promise((resolve) => {
      if (!this.isRecording) {
        resolve(null);
        return;
      }

      clearInterval(this.timerInterval);

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
        
        // Clean up stream tracks
        if (this.stream) {
          this.stream.getTracks().forEach(track => track.stop());
          this.stream = null;
        }
        
        if (this.audioContext) {
          this.audioContext.close();
          this.audioContext = null;
        }

        this.isRecording = false;
        resolve({
          blob: audioBlob,
          duration: this.elapsedTime
        });
      };

      this.mediaRecorder.stop();
    });
  }

  /**
   * Retrieves the raw volume levels/frequency data for visualization
   * @returns {Uint8Array}
   */
  getVisualizerData() {
    if (this.analyser && this.dataArray) {
      this.analyser.getByteFrequencyData(this.dataArray);
      return this.dataArray;
    }
    return null;
  }
}
