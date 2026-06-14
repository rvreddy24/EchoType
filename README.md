# 🕷️ EchoType — AI Voice Assistant & HUD Dashboard

<div align="center">

![Spider-Man × Iron Man HUD Theme](https://img.shields.io/badge/Theme-Spider--Man_%C3%97_Iron_Man-e8001c?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0xMiAyQzYuNDggMiAyIDYuNDggMiAxMnM0LjQ4IDEwIDEwIDEwIDEwLTQuNDggMTAtMTBTMTcuNTIgMiAxMiAyeiIvPjwvc3ZnPg==)
![Python](https://img.shields.io/badge/Python-3.11+-3776ab?style=for-the-badge&logo=python&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-ffa500?style=for-the-badge)
![Platform](https://img.shields.io/badge/Platform-Windows-1740d8?style=for-the-badge&logo=windows)
![Ollama](https://img.shields.io/badge/LLM-Ollama%20%7C%20Local-e8001c?style=for-the-badge)

**A fully local, offline-capable AI voice assistant with a stunning Spider-Man × Iron Man holographic HUD.**  
Wake word detection · Real-time voice transcription · Local LLM chat · Edge TTS · Web dashboard

</div>

---

## 🎬 What Is EchoType?

EchoType is a premium AI voice assistant that runs **entirely on your machine** — no cloud required. Say **"Auto"** and it wakes up, listens to you, transcribes your voice using **faster-whisper**, sends it to a **local Ollama LLM**, and speaks the response back using **Edge TTS**.

All of this is wrapped in a **holographic HUD web dashboard** — Spider-Man crimson & blue web patterns, Iron Man gold trim, animated spider web background, pulsing visualizer rings, and real-time transcript feed.

---

## ✨ Features

| Feature | Details |
|---|---|
| 🕷️ **Wake Word** | Say `"Auto"` to activate — always listening locally |
| 🎙️ **Voice Transcription** | `faster-whisper` (tiny/base model) — fully offline |
| 🧠 **Local LLM Chat** | Powered by **Ollama** (`qwen2.5:3b` by default) |
| 🔊 **Text-to-Speech** | Microsoft **Edge TTS** (Jenny Neural voice) |
| 💬 **Chat Memory** | Persistent conversation history across sessions |
| 🌐 **Web HUD** | Full-screen Spider-Man × Iron Man holographic dashboard |
| 🕸️ **Spider Web BG** | Animated canvas web — spokes, rings, corner anchors |
| 🎨 **Visualizer** | Red/blue/gold web-ring audio visualizer |
| 🔁 **SSE Streaming** | Real-time token streaming from LLM to browser |
| 📡 **Local HTTP Server** | Built-in server on `localhost:8000` — no Node/npm needed |
| 🔒 **100% Offline** | No API keys, no internet required |

---

## 🚀 Quick Start

### Prerequisites

- **Windows 10/11**
- **Python 3.11+** with pip
- **[Ollama](https://ollama.com/download)** installed and running
- A pulled model: `ollama pull qwen2.5:3b`

### 1. Clone & Install

```powershell
git clone https://github.com/rvreddy24/EchoType.git
cd EchoType

# Create a virtual environment
python -m venv py-env
.\py-env\Scripts\activate

# Install dependencies
pip install faster-whisper torch torchaudio edge-tts numpy sounddevice pyaudio
```

### 2. Pull an Ollama Model

```powershell
ollama pull qwen2.5:3b
```

> Any Ollama-compatible model works. Edit `config.json` to change the model name.

### 3. Run EchoType

**Option A — From source (recommended for development):**
```powershell
python flowscribe.py
```

**Option B — Pre-built binary:**
```powershell
.\bin\EchoType.exe
```

### 4. Open the Dashboard

Navigate to **[http://localhost:8000](http://localhost:8000)** in your browser.

Say **"Auto"** to activate the assistant!

---

## 🕸️ The HUD Interface

The web dashboard is a **Spider-Man × Iron Man themed holographic HUD** built with pure HTML, CSS, and Canvas JS.

### Visual Design
- 🕸️ **Animated spider web canvas** — 16 radial spokes + 9 concentric rings with vibration physics
- 🔴🔵 **Red & Blue dominant** — Spider-Man crimson + deep blue suit color palette
- 🟡 **Iron Man gold trim** — corner anchors, panel labels, inner web rings
- 🕷️ **Spider logo** — 8-legged SVG spider with gold eyes that breathes/pulses
- 🎯 **Corner web anchors** — SVG web strands shoot inward from all 4 corners
- 💫 **Scan line** — Blue → Red → Gold sweep across the screen
- 🔮 **Visualizer** — Web-ring waveform: red outer, blue inner, gold mini-spokes

### Layout (3-Column HUD)
```
┌──────────────────────────────────────────────────┐
│  🕷️ AUTO │  [WAKE STATUS PILL]  │  NEURAL LINK  │  ← Top Bar
├─────────────┬──────────────────┬────────────────┤
│ TRANSCRIPT  │   ⬤ CORE ORB    │   MEMORY BANK  │
│ LOG FEED    │  Web Visualizer  │   & SESSIONS   │
│             │  Rotating Rings  │                │
├─────────────┴──────────────────┴────────────────┤
│  💬 CHAT INPUT BAR              [SEND] [CLEAR]  │  ← Bottom
└──────────────────────────────────────────────────┘
```

---

## ⚙️ Configuration

Edit `config.json` in the project root (created on first run):

```json
{
  "model": "qwen2.5:3b",
  "ollama_host": "http://localhost:11434",
  "wake_word": "auto",
  "tts_voice": "en-US-JennyNeural",
  "tts_rate": "+10%",
  "whisper_model": "tiny",
  "memory_enabled": true,
  "max_memory_turns": 20
}
```

| Key | Default | Description |
|---|---|---|
| `model` | `qwen2.5:3b` | Any installed Ollama model |
| `wake_word` | `auto` | Word to trigger activation |
| `tts_voice` | `en-US-JennyNeural` | Edge TTS voice |
| `whisper_model` | `tiny` | `tiny`, `base`, `small`, `medium` |
| `memory_enabled` | `true` | Persist chat history |

---

## 🛠️ Architecture

```
flowscribe.py                   ← Single-file Python backend
├── faster-whisper              ← Voice → text (offline)
├── Ollama HTTP API             ← Text → LLM response (local)
├── edge-tts                    ← Text → speech audio
├── sounddevice                 ← Mic input / audio playback
├── LocalAPIHandler             ← HTTP server (port 8000)
│   ├── GET  /                  ← Serves index.html
│   ├── GET  /css/, /js/        ← Serves static assets
│   ├── POST /chat              ← LLM inference endpoint
│   ├── GET  /events            ← SSE stream (real-time tokens)
│   ├── GET  /tts?text=...      ← Edge TTS audio endpoint
│   └── GET/POST /memory        ← Persistent memory CRUD
└── Wake Word Thread            ← Always-on VAD + whisper loop

index.html + css/styles.css + js/auto.js   ← Frontend HUD
```

---

## 🔧 Rebuilding the Executable

If you modify `flowscribe.py` and want to repackage:

```powershell
# Activate your venv first
.\py-env\Scripts\activate

# Build
python -m PyInstaller EchoType.spec --noconfirm
```

The binary lands in `bin\EchoType.exe`.

> ⚠️ Make sure to quit EchoType from the system tray before rebuilding to avoid `PermissionError`.

---

## 🐛 Troubleshooting

| Problem | Solution |
|---|---|
| `cublas64_12.dll not found` | Normal on CPU-only systems — whisper falls back to CPU automatically |
| Wake word not triggering | Check mic permissions in Windows Settings → Privacy → Microphone |
| Ollama connection refused | Run `ollama serve` in a separate terminal |
| Old CSS/JS still loading | Hard refresh: **Ctrl+Shift+R** (cache-busting is built in via `?v=2.3`) |
| Port 8000 already in use | Kill existing process: `netstat -ano \| findstr :8000` then `taskkill /PID <pid> /F` |

---

## 📁 Project Structure

```
EchoType/
├── flowscribe.py        ← Main backend (server + VAD + LLM + TTS)
├── index.html           ← HUD frontend entry point
├── css/
│   └── styles.css       ← Spider-Man × Iron Man theme
├── js/
│   └── auto.js          ← Frontend logic + canvas animations
├── config.json          ← Runtime config (gitignored)
├── memory.json          ← Persistent memory (gitignored)
├── bin/                 ← Pre-built Windows executable
│   ├── EchoType.exe
│   ├── css/
│   ├── js/
│   └── index.html
├── EchoType.spec        ← PyInstaller spec
└── py-env/              ← Python virtualenv (gitignored)
```

---

## 🗺️ Roadmap

- [ ] **Multi-model switching** — Switch Ollama models from the HUD without restarting
- [ ] **Streaming TTS** — Stream audio as tokens arrive for lower latency responses
- [ ] **Custom wake word** — Train your own wake word via the settings panel
- [ ] **System tray icon** — Windows tray indicator showing listening state
- [ ] **Voice shortcuts** — Say a keyword to paste pre-configured boilerplate text
- [ ] **Plugin system** — Hook into external tools (browser, VS Code, Slack)

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

<div align="center">

Made with 🕷️ and ❤️ by **rvreddy24**

*"With great power comes great responsibility... and a pretty sick HUD."*

</div>
