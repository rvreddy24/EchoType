/**
 * API Keys and Model Settings Key names
 */
const KEYS = {
  GEMINI_API_KEY: 'ai_voice_to_text_gemini_key',
  OPENAI_API_KEY: 'ai_voice_to_text_openai_key',
  SELECTED_ENGINE: 'ai_voice_to_text_engine', // 'gemini' | 'openai' | 'webspeech'
  GEMINI_MODEL: 'ai_voice_to_text_gemini_model', // 'gemini-1.5-flash' | 'gemini-2.5-flash'
};

/**
 * Retrieve saved API Keys and Settings
 */
export function getSettings() {
  return {
    geminiKey: localStorage.getItem(KEYS.GEMINI_API_KEY) || '',
    openaiKey: localStorage.getItem(KEYS.OPENAI_API_KEY) || '',
    engine: localStorage.getItem(KEYS.SELECTED_ENGINE) || 'webspeech',
    geminiModel: localStorage.getItem(KEYS.GEMINI_MODEL) || 'gemini-1.5-flash',
  };
}

/**
 * Save settings to localStorage
 */
export function saveSettings({ geminiKey, openaiKey, engine, geminiModel }) {
  if (geminiKey !== undefined) localStorage.setItem(KEYS.GEMINI_API_KEY, geminiKey.trim());
  if (openaiKey !== undefined) localStorage.setItem(KEYS.OPENAI_API_KEY, openaiKey.trim());
  if (engine !== undefined) localStorage.setItem(KEYS.SELECTED_ENGINE, engine);
  if (geminiModel !== undefined) localStorage.setItem(KEYS.GEMINI_MODEL, geminiModel);
}

/**
 * Transcribes audio via the Gemini API.
 * Uses the Files API to upload the file, and then generateContent with a structured JSON schema.
 * @param {Blob} audioBlob - The audio recording or uploaded file blob.
 * @param {string} fileName - File name to store in the Files API.
 * @param {Function} onProgress - Callback for upload progress messages.
 * @returns {Promise<Array<Object>>} - The transcript segments array.
 */
export async function transcribeWithGemini(audioBlob, fileName, onProgress = () => {}) {
  const settings = getSettings();
  const apiKey = settings.geminiKey;
  const model = settings.geminiModel;

  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please configure it in Settings.');
  }

  onProgress('Initializing audio upload to Gemini Files API...');

  // Step 1: Initialize Resumable Upload
  const mimeType = audioBlob.type || 'audio/mp3';
  const initUrl = `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`;

  const initResponse = await fetch(initUrl, {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': audioBlob.size,
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      file: { display_name: fileName },
    }),
  });

  if (!initResponse.ok) {
    const errText = await initResponse.text();
    throw new Error(`Failed to initialize upload: ${initResponse.statusText}. ${errText}`);
  }

  const uploadUrl = initResponse.headers.get('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('Failed to get upload URL from Gemini response headers.');
  }

  onProgress('Uploading audio file bytes...');

  // Step 2: Upload the actual audio file bytes
  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    },
    body: audioBlob,
  });

  if (!uploadResponse.ok) {
    const errText = await uploadResponse.text();
    throw new Error(`Failed to upload audio: ${uploadResponse.statusText}. ${errText}`);
  }

  const uploadResult = await uploadResponse.json();
  const fileUri = uploadResult.file.uri;
  const fileMime = uploadResult.file.mimeType;

  onProgress('Audio uploaded successfully. Starting transcription (this can take 15-45 seconds depending on file length)...');

  // Step 3: Run generateContent using the fileUri and a structured response schema
  const genUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [
          { fileData: { fileUri: fileUri, mimeType: fileMime } },
          {
            text: 'Please transcribe the following audio. Output structured transcript segments with timestamps. If there are multiple speakers, identify them (e.g., "Speaker 1", "Speaker 2") by analyzing voice patterns. Transcribe all spoken words accurately.',
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            start: {
              type: 'number',
              description: 'The starting timestamp of this segment in seconds (e.g., 5.4)',
            },
            end: {
              type: 'number',
              description: 'The ending timestamp of this segment in seconds (e.g., 10.1)',
            },
            speaker: {
              type: 'string',
              description: 'The speaker identifier, e.g., Speaker 1 or Speaker 2. Null if speaker change cannot be detected.',
            },
            text: {
              type: 'string',
              description: 'The exact text spoken in this time window.',
            },
          },
          required: ['start', 'end', 'text'],
        },
      },
    },
  };

  const genResponse = await fetch(genUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!genResponse.ok) {
    const errText = await genResponse.text();
    throw new Error(`Failed to generate transcription content: ${genResponse.statusText}. ${errText}`);
  }

  const genResult = await genResponse.json();
  onProgress('Parsing transcript data...');

  try {
    const candidate = genResult.candidates[0];
    const textOutput = candidate.content.parts[0].text;
    const parsedTranscript = JSON.parse(textOutput.trim());
    return parsedTranscript;
  } catch (error) {
    console.error('Failed to parse Gemini response:', genResult, error);
    throw new Error('Failed to parse transcription response. Make sure the API key is active and try again.');
  }
}

/**
 * Transcribes audio via the OpenAI Whisper API.
 * @param {Blob} audioBlob - The audio recording or uploaded file blob.
 * @param {string} fileName - File name.
 * @param {Function} onProgress - Callback for upload status.
 * @returns {Promise<Array<Object>>} - The transcript segments array.
 */
export async function transcribeWithOpenAI(audioBlob, fileName, onProgress = () => {}) {
  const settings = getSettings();
  const apiKey = settings.openaiKey;

  if (!apiKey) {
    throw new Error('OpenAI API Key is missing. Please configure it in Settings.');
  }

  onProgress('Sending audio file to OpenAI Whisper API...');

  // Whisper requires a file extension in the filename, so wrap blob
  const file = new File([audioBlob], fileName.endsWith('.wav') || fileName.endsWith('.mp3') ? fileName : `${fileName}.mp3`, {
    type: audioBlob.type,
  });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('model', 'whisper-1');
  formData.append('response_format', 'verbose_json');

  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI Whisper error: ${response.statusText}. ${errText}`);
  }

  const result = await response.json();
  onProgress('Formatting transcript segments...');

  // Map OpenAI response format to our schema: { start, end, speaker, text }
  if (result.segments && Array.isArray(result.segments)) {
    return result.segments.map((seg) => ({
      start: seg.start,
      end: seg.end,
      speaker: 'Speaker', // Whisper does not support native diarization out-of-the-box
      text: seg.text.trim(),
    }));
  }

  // Fallback if no segments returned
  return [
    {
      start: 0,
      end: result.duration || 0,
      speaker: 'Speaker',
      text: result.text || '',
    },
  ];
}

/**
 * Executes a post-processing helper prompt against Gemini (e.g. summarize, action items).
 * @param {Array<Object>} transcript - The transcript segments array.
 * @param {string} systemPrompt - What the AI should do (e.g. summarize, find actions, translate).
 * @param {string} [customQuery] - Optional custom prompt query.
 * @returns {Promise<string>} - The AI analysis response.
 */
export async function analyzeTranscriptWithGemini(transcript, systemPrompt, customQuery = '') {
  const settings = getSettings();
  const apiKey = settings.geminiKey;
  const model = settings.geminiModel;

  if (!apiKey) {
    throw new Error('Gemini API Key is required for analysis. Configure it in Settings.');
  }

  // Format transcript into readable text for context
  const transcriptText = transcript
    .map((seg) => {
      const timeStr = new Date(seg.start * 1000).toISOString().substr(11, 8);
      const speakerStr = seg.speaker ? `${seg.speaker}: ` : '';
      return `[${timeStr}] ${speakerStr}${seg.text}`;
    })
    .join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const prompt = `${systemPrompt}\n\n${customQuery ? `Specific Question/Instruction: ${customQuery}\n\n` : ''}Transcript Content:\n"""\n${transcriptText}\n"""`;

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to generate analysis: ${response.statusText}. ${errText}`);
  }

  const result = await response.json();
  try {
    return result.candidates[0].content.parts[0].text;
  } catch (error) {
    console.error('Failed to parse Gemini analysis response:', result, error);
    throw new Error('Could not parse AI analysis output.');
  }
}
