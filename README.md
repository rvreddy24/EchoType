# 🌌 EchoType

**EchoType** is a premium, system-wide AI-powered voice dictation assistant and web companion dashboard for Windows. Designed to replicate the seamless productivity of **wisprflow.ai**, it runs silently in the background, intercepts a global hotkey, records your voice, refines it using advanced Gemini AI models, and instantly pastes the polished text into your active window.

---

## ✨ Core Features

- 🎙️ **Universal Dictation**: Works in any text area across Windows (VS Code, Cursor, Chrome, Slack, Teams, Outlook, Word).
- ⚡ **Dual-Mode Recording**:
  - **Hold-to-Speak**: Hold your configured hotkey while speaking, release to paste.
  - **Click-to-Speak**: Tap your configured hotkey to toggle recording on, speak, and tap it again to stop and paste.
  - *Supported Hotkeys (Selectable in settings)*:
    - **`F8`** (Default, recommended)
    - **`Right Alt`** (Excellent for thumb-accessible dictation)
    - **`Scroll Lock`**
    - **`Caps Lock`**
- 🧠 **Context-Aware Refinement Modes**:
  - **Standard Dictation**: Removes filler words (`um`, `uh`, `like`), cleans grammar, and punctuates.
  - **Refined Polish**: Rewrites conversational thoughts into professional, elegant English.
  - **Code Syntax**: Converts spoken instructions directly into programming code or markdown.
  - **Meeting Notes**: Summarizes briefings into action items and bullet-pointed summaries.
- 🔔 **Smooth Audio Feedback**: Uses native Windows Speech chimes (`Speech On.wav`/`Speech Off.wav`) for premium auditory cues.
- 🌌 **Glassmorphic HUD**: Floating overlay panel with a real-time volume indicator ring that pulses dynamically with your voice.
- 🗣️ **Custom Voice Shortcuts**: Program custom keywords to paste boilerplate text instantly (e.g., say *"insert daily update"* to paste your standup notes).
- 💾 **Persistent Settings**: Configurations are saved in a local `config.json` next to the executable, persisting across restarts.

---

## 🚀 Quick Start

### 1. The Desktop App (Background Dictation)
We have compiled the background script into a standalone Windows executable. It runs without opening any command prompt windows.
1. Navigate to the **`bin/`** directory in your project folder.
2. Double-click **`EchoType.exe`** to start it.
3. You will see a purple microphone icon appear in your **Windows System Tray** (near the clock).
4. Right-click the icon, select **Open Settings**, and input your **Gemini API Key**.
5. Focus any text field, hold **`F8`**, speak, and release!

### 2. The Web Companion Dashboard (History & Analytics)
Manage past transcriptions, upload pre-recorded audio, and use the AI analysis chat.
1. In your terminal, launch the local server:
   ```powershell
   npx vite
   ```
2. Open the URL provided in the console (usually `http://localhost:5173`).
3. Click **API Settings** in the bottom-left corner to configure your API keys.
4. Record audio in-browser or upload files to view timestamps and run AI analysis tools.

---

## ⚙️ Configuration & Customization

### Gemini Models
EchoType supports multiple models to trade off speed, cost, and complexity:
- **`gemini-2.5-flash-lite`** / **`gemini-2.0-flash-lite`** *(Recommended for Dictation)*: Ultra-fast, near-zero latency, and highly cost-effective.
- **`gemini-1.5-flash`** / **`gemini-2.5-flash`** *(Recommended Default)*: Fast and balanced; handles formatting and punctuation cleanup beautifully.
- **`gemini-1.5-pro`** *(Recommended for Web Uploads)*: High reasoning; best for meeting diarization and technical/noisy audio files.

### Custom Voice Shortcuts
Open the `config.json` file created in your `bin/` directory (next to `EchoType.exe`) to configure custom snippets:
```json
"voice_shortcuts": {
    "insert email signature": "Best regards,\n[Your Name]",
    "insert daily update": "Here is my daily update:\n- Working on project integration\n- Blocked by: None\n- Next steps: Testing"
}
```

---

## 🛠️ Troubleshooting & Development

### Rebuilding the Executable
If you edit the Python source file (`flowscribe.py`) and wish to re-package the standalone executable, run:
```powershell
python -m PyInstaller --onefile --noconsole --name EchoType --distpath bin --noconfirm flowscribe.py
```
*Note: If you receive a `PermissionError: Access is denied` during the build, make sure to close the active app first by right-clicking the tray icon and selecting **Quit EchoType**.*

### Python Development dependencies
If running from source, ensure you have Python 3.11+ and dependencies installed:
```powershell
pip install pynput sounddevice soundfile numpy requests pyperclip pystray Pillow
```

---

## 📅 Roadmap & Future Updates

> [!NOTE]
> **New Update Coming Soon**
> A new feature update is currently planned to refine dictation and web companion capabilities:
> - **Advanced Voice Snippets**: A user interface inside the Web Companion to easily manage voice shortcuts without editing JSON files.
> - **Offline Mode**: Local, offline transcription fallback utilizing smaller on-device Whisper models.
> - **Improved Audio Routing**: Auto-detection of active microphone inputs and automatic noise suppression filters.
