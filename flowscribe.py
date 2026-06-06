import os
import sys
import json
import time
import io
import wave
import base64
import threading
import queue
import tkinter as tk
from tkinter import ttk, messagebox
import requests
import numpy as np
import sounddevice as sd
import soundfile as sf
import pyperclip
from pynput import keyboard
from pystray import Icon, Menu, MenuItem
from PIL import Image, ImageDraw
import winsound

# Configuration File Path (Handles PyInstaller frozen executable path vs raw script path)
if getattr(sys, 'frozen', False):
    CONFIG_DIR = os.path.dirname(sys.executable)
else:
    CONFIG_DIR = os.path.abspath(os.path.dirname(__file__))

CONFIG_PATH = os.path.join(CONFIG_DIR, 'config.json')

# Default Configuration
DEFAULT_CONFIG = {
    "gemini_api_key": "",
    "openai_api_key": "",
    "engine": "gemini",  # "gemini" | "openai"
    "gemini_model": "gemini-1.5-flash",
    "hotkey": "F8",  # "F8" | "Right Alt" | "Scroll Lock" | "Caps Lock"
    "mode": "Standard Dictation",  # "Standard Dictation" | "Refined Polish" | "Code Syntax" | "Meeting Notes"
    "paste_method": "clipboard",  # "clipboard" | "typing"
    "sound_effects": True,
    "show_hud": True,
    "voice_shortcuts": {}
}

# System Prompts for different Modes
SYSTEM_PROMPTS = {
    "Standard Dictation": (
        "You are an expert speech-to-text post-processor. Clean up and format the following transcript. "
        "Correct grammar, spelling, and punctuation. Remove filler words like 'um', 'uh', 'like', 'you know'. "
        "Fix paragraphs so they are readable, but preserve the speaker's original tone, style, and vocabulary. "
        "Do not add any introductory or concluding comments. Output ONLY the polished text."
    ),
    "Refined Polish": (
        "You are a professional writing assistant. Rewrite and polish the following spoken thoughts into clear, "
        "elegant, and professional English. Fix any fragmented sentences, improve word choices, and format it beautifully. "
        "Maintain the speaker's core intent and ideas, but make it sound structured, articulate, and well-thought-out. "
        "Do not add any meta-commentary. Output ONLY the polished text."
    ),
    "Code Syntax": (
        "You are a programming assistant. Convert the following spoken instructions or code snippet dictation into "
        "correct programming code, comments, or technical markdown. Handle technical terms, variable naming (camelCase, snake_case), "
        "and file paths accurately. Do not explain the code. Output ONLY the code or markdown block."
    ),
    "Meeting Notes": (
        "You are a meeting scribe. Summarize the following dictation into clear meeting notes, including a brief summary, "
        "key discussion points, and action items in bullet points. Output ONLY the formatted notes."
    )
}

class ConfigManager:
    """Manages loading, saving, and caching application configurations."""
    def __init__(self):
        self.config = DEFAULT_CONFIG.copy()
        self.load()

    def load(self):
        try:
            if os.path.exists(CONFIG_PATH):
                with open(CONFIG_PATH, 'r') as f:
                    saved = json.load(f)
                    self.config.update(saved)
            else:
                self.save()
        except Exception as e:
            print(f"Error loading config: {e}")

    def save(self):
        try:
            with open(CONFIG_PATH, 'w') as f:
                json.dump(self.config, f, indent=4)
        except Exception as e:
            print(f"Error saving config: {e}")

    def get(self, key, default=None):
        return self.config.get(key, default)

    def set(self, key, value):
        self.config[key] = value
        self.save()

# Global configuration instance
config_manager = ConfigManager()

class SoundManager:
    """Handles async feedback sounds using winsound."""
    @staticmethod
    def play(sound_type):
        if not config_manager.get("sound_effects", True):
            return

        def _run():
            try:
                media_dir = r"C:\Windows\Media"
                start_wav = os.path.join(media_dir, "Speech On.wav")
                success_wav = os.path.join(media_dir, "Speech Off.wav")
                error_wav = os.path.join(media_dir, "Speech Misunderstood.wav")

                if sound_type == "start" and os.path.exists(start_wav):
                    winsound.PlaySound(start_wav, winsound.SND_FILENAME)
                elif sound_type == "success" and os.path.exists(success_wav):
                    winsound.PlaySound(success_wav, winsound.SND_FILENAME)
                elif sound_type == "error" and os.path.exists(error_wav):
                    winsound.PlaySound(error_wav, winsound.SND_FILENAME)
                else:
                    # Fallback to smooth system aliases if Speech files are not available
                    if sound_type == "start":
                        winsound.PlaySound("SystemNotification", winsound.SND_ALIAS)
                    elif sound_type == "success":
                        winsound.PlaySound("SystemAsterisk", winsound.SND_ALIAS)
                    elif sound_type == "error":
                        winsound.PlaySound("SystemHand", winsound.SND_ALIAS)
            except Exception as e:
                # Gentle frequency fallback if audio engine fails
                try:
                    if sound_type == "start":
                        winsound.Beep(520, 100)
                    elif sound_type == "success":
                        winsound.Beep(780, 150)
                    elif sound_type == "error":
                        winsound.Beep(260, 250)
                except Exception:
                    pass

        threading.Thread(target=_run, daemon=True).start()

class AudioRecorder:
    """Records audio from microphone into memory and tracks volume."""
    def __init__(self):
        self.fs = 16000
        self.channels = 1
        self.recording = False
        self.chunks = []
        self._stream = None
        self.current_volume = 0.0

    def _callback(self, indata, frames, time, status):
        if self.recording:
            self.chunks.append(indata.copy())
            # Calculate RMS for volume metering
            rms = np.sqrt(np.mean(indata**2))
            self.current_volume = float(rms)

    def start(self):
        self.chunks = []
        self.recording = True
        self.current_volume = 0.0
        try:
            self._stream = sd.InputStream(
                samplerate=self.fs,
                channels=self.channels,
                dtype='float32',
                callback=self._callback
            )
            self._stream.start()
        except Exception as e:
            self.recording = False
            raise e

    def stop(self):
        if not self.recording:
            return None
            
        self.recording = False
        if self._stream:
            self._stream.stop()
            self._stream.close()
            self._stream = None

        if not self.chunks:
            return None

        # Concatenate audio data
        audio_data = np.concatenate(self.chunks, axis=0)
        
        # Write to WAV buffer
        wav_buffer = io.BytesIO()
        sf.write(wav_buffer, audio_data, self.fs, format='WAV', subtype='PCM_16')
        wav_buffer.seek(0)
        return wav_buffer.read()

class APIClient:
    """Handles transcription and post-processing APIs client-side."""
    @staticmethod
    def transcribe(audio_bytes):
        engine = config_manager.get("engine", "gemini")
        if engine == "gemini":
            return APIClient._transcribe_gemini(audio_bytes)
        elif engine == "openai":
            return APIClient._transcribe_openai(audio_bytes)
        else:
            raise ValueError(f"Unknown engine: {engine}")

    @staticmethod
    def _transcribe_gemini(audio_bytes):
        api_key = config_manager.get("gemini_api_key", "").strip()
        model = config_manager.get("gemini_model", "gemini-1.5-flash")
        mode = config_manager.get("mode", "Standard Dictation")
        system_prompt = SYSTEM_PROMPTS.get(mode, SYSTEM_PROMPTS["Standard Dictation"])

        if not api_key:
            raise ValueError("Gemini API Key is missing. Open Settings from the system tray to enter your key.")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        
        # Base64 encode the audio bytes
        audio_base64 = base64.b64encode(audio_bytes).decode('utf-8')

        payload = {
            "contents": [
                {
                    "parts": [
                        {
                            "inlineData": {
                                "mimeType": "audio/wav",
                                "data": audio_base64
                            }
                        },
                        {
                            "text": system_prompt
                        }
                    ]
                }
            ]
        }

        response = requests.post(url, json=payload, headers={"Content-Type": "application/json"}, timeout=30)
        
        if response.status_code != 200:
            raise RuntimeError(f"Gemini API Error ({response.status_code}): {response.text}")

        res_json = response.json()
        try:
            text = res_json['candidates'][0]['content']['parts'][0]['text']
            return text.strip()
        except (KeyError, IndexError):
            raise RuntimeError(f"Failed to parse Gemini response: {response.text}")

    @staticmethod
    def _transcribe_openai(audio_bytes):
        api_key = config_manager.get("openai_api_key", "").strip()
        mode = config_manager.get("mode", "Standard Dictation")
        system_prompt = SYSTEM_PROMPTS.get(mode, SYSTEM_PROMPTS["Standard Dictation"])

        if not api_key:
            raise ValueError("OpenAI API Key is missing. Open Settings from the system tray to enter your key.")

        # Whisper Transcription request
        whisper_url = "https://api.openai.com/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {api_key}"}
        
        # Wrap bytes in a file-like object with a name
        files = {
            'file': ('dictation.wav', audio_bytes, 'audio/wav')
        }
        data = {
            'model': 'whisper-1'
        }

        response = requests.post(whisper_url, headers=headers, files=files, data=data, timeout=30)
        
        if response.status_code != 200:
            raise RuntimeError(f"OpenAI Whisper API Error ({response.status_code}): {response.text}")

        raw_transcript = response.json().get('text', '').strip()

        if not raw_transcript:
            return ""

        # Send raw transcript to GPT model for formatting/polishing if selected mode is not Standard
        # We use gpt-4o-mini for fast post-processing
        gpt_url = "https://api.openai.com/v1/chat/completions"
        gpt_payload = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": raw_transcript}
            ],
            "temperature": 0.3
        }

        gpt_headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }

        gpt_res = requests.post(gpt_url, headers=gpt_headers, json=gpt_payload, timeout=20)
        if gpt_res.status_code == 200:
            return gpt_res.json()['choices'][0]['message']['content'].strip()
        else:
            # Fallback to raw transcript if GPT polishing fails
            print(f"GPT polishing failed: {gpt_res.text}. Returning raw transcript.")
            return raw_transcript

class HUDOverlay(tk.Toplevel):
    """Semi-transparent, frameless floating HUD for real-time dictation feedback."""
    def __init__(self, root):
        super().__init__(root)
        self.overrideredirect(True)
        self.attributes('-topmost', True)
        self.attributes('-alpha', 0.95)
        
        # Position bottom-right (above taskbar)
        screen_w = self.winfo_screenwidth()
        screen_h = self.winfo_screenheight()
        self.w = 280
        self.h = 70
        self.x = screen_w - self.w - 30
        self.y = screen_h - self.h - 60
        self.geometry(f"{self.w}x{self.h}+{self.x}+{self.y}")

        # Rounded corner design using a canvas
        self.canvas = tk.Canvas(self, width=self.w, height=self.h, bg='#12131A', highlightthickness=0)
        self.canvas.pack(fill='both', expand=True)
        
        # Draw background and border glows
        self.border_glow = self.canvas.create_rectangle(2, 2, self.w-2, self.h-2, outline='#8B5CF6', width=2)
        
        # Audio visualization ring
        self.circle_id = self.canvas.create_oval(25, 15, 55, 45, fill='#1E1F2E', outline='#06B6D4', width=3)
        
        # Status labels
        self.status_text = self.canvas.create_text(75, 23, text="Ready", fill='#E2E8F0', font=('Outfit', 11, 'bold'), anchor='w')
        self.sub_text = self.canvas.create_text(75, 45, text="Hold F8 to dictate", fill='#94A3B8', font=('Outfit', 8), anchor='w')
        
        self.smooth_volume = 0.0
        self.state = "IDLE"
        self.withdraw()  # Start hidden

    def show_recording(self, hotkey_name):
        self.state = "RECORDING"
        self.deiconify()
        self.canvas.itemconfig(self.border_glow, outline='#06B6D4') # Cyan for recording
        self.canvas.itemconfig(self.circle_id, outline='#06B6D4', fill='#1E2E2E')
        self.canvas.itemconfig(self.status_text, text="Listening...", fill='#E2E8F0')
        self.canvas.itemconfig(self.sub_text, text=f"Release {hotkey_name} to stop", fill='#94A3B8')
        self.smooth_volume = 0.0

    def update_volume(self, vol):
        if self.state != "RECORDING":
            return
        # Exponential smoothing
        self.smooth_volume = self.smooth_volume * 0.6 + vol * 0.4
        
        # Scale radius based on volume
        base_r = 15
        max_added_r = 15
        added_r = min(self.smooth_volume * 90, max_added_r)
        
        # Center of oval is (40, 35)
        cx, cy = 40, 35
        r = base_r + added_r
        self.canvas.coords(self.circle_id, cx - r, cy - r, cx + r, cy + r)
        self.canvas.itemconfig(self.circle_id, width=3 + int(self.smooth_volume * 12))

    def show_processing(self):
        self.state = "PROCESSING"
        self.deiconify()
        self.canvas.itemconfig(self.border_glow, outline='#8B5CF6') # Purple for processing
        self.canvas.itemconfig(self.circle_id, outline='#8B5CF6', fill='#221F35')
        self.canvas.itemconfig(self.status_text, text="Processing...", fill='#E2E8F0')
        self.canvas.itemconfig(self.sub_text, text="AI is refining text", fill='#94A3B8')
        
        # Reset circle position
        self.canvas.coords(self.circle_id, 25, 15, 55, 45)
        self.canvas.itemconfig(self.circle_id, width=3)
        self._animate_processing(0)

    def _animate_processing(self, step):
        if self.state != "PROCESSING":
            return
        # Pulse the circle color/opacity slightly
        colors = ['#8B5CF6', '#A78BFA', '#C084FC', '#D8B4FE', '#C084FC', '#A78BFA']
        color = colors[step % len(colors)]
        self.canvas.itemconfig(self.circle_id, outline=color)
        self.after(100, lambda: self._animate_processing(step + 1))

    def show_success(self, text_preview):
        self.state = "SUCCESS"
        self.deiconify()
        self.canvas.itemconfig(self.border_glow, outline='#10B981') # Green for success
        self.canvas.itemconfig(self.circle_id, outline='#10B981', fill='#1A2E26')
        self.canvas.itemconfig(self.status_text, text="Pasted!", fill='#E2E8F0')
        # Truncate text preview
        preview = (text_preview[:28] + '...') if len(text_preview) > 28 else text_preview
        self.canvas.itemconfig(self.sub_text, text=preview, fill='#A7F3D0')
        self.canvas.coords(self.circle_id, 25, 15, 55, 45)
        
        # Hide after 1.5 seconds
        self.after(1500, self.hide)

    def show_error(self, err_msg):
        self.state = "ERROR"
        self.deiconify()
        self.canvas.itemconfig(self.border_glow, outline='#EF4444') # Red for error
        self.canvas.itemconfig(self.circle_id, outline='#EF4444', fill='#2E1A1A')
        self.canvas.itemconfig(self.status_text, text="Error", fill='#FCA5A5')
        # Truncate error
        preview = (err_msg[:30] + '...') if len(err_msg) > 30 else err_msg
        self.canvas.itemconfig(self.sub_text, text=preview, fill='#EF4444')
        self.canvas.coords(self.circle_id, 25, 15, 55, 45)
        
        # Hide after 3 seconds
        self.after(3000, self.hide)

    def hide(self):
        if self.state in ["RECORDING", "PROCESSING"]:
            return # Don't hide while active
        self.state = "IDLE"
        self.withdraw()

class SettingsGUI(tk.Toplevel):
    """Configuration menu for EchoType settings."""
    def __init__(self, root, on_save_callback):
        super().__init__(root)
        self.title("EchoType Settings")
        self.geometry("450x620")
        self.resizable(False, False)
        self.on_save = on_save_callback

        # Focus force
        self.grab_set()
        
        # Styling
        style = ttk.Style(self)
        style.theme_use('vista')
        
        # Dark Theme Configuration
        self.configure(bg='#0F172A')
        
        # Outer Frame
        main_frame = tk.Frame(self, bg='#0F172A', padx=20, pady=20)
        main_frame.pack(fill='both', expand=True)

        # Header Title
        title_lbl = tk.Label(main_frame, text="ECHOTYPE CONFIGURATION", bg='#0F172A', fg='#E2E8F0', font=('Outfit', 14, 'bold'))
        title_lbl.pack(anchor='w', pady=(0, 15))

        # API Keys Section
        api_section = tk.LabelFrame(main_frame, text=" API Credentials ", bg='#0F172A', fg='#38BDF8', font=('Outfit', 10, 'bold'), padx=10, pady=10, bd=1, relief='solid')
        api_section.pack(fill='x', pady=5)

        tk.Label(api_section, text="Gemini API Key:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9)).pack(anchor='w')
        self.gemini_key_var = tk.StringVar(value=config_manager.get("gemini_api_key", ""))
        self.gemini_entry = tk.Entry(api_section, textvariable=self.gemini_key_var, show="*", bg='#1E293B', fg='#F8FAFC', insertbackground='white', bd=0, highlightthickness=1, highlightbackground='#334155', highlightcolor='#38BDF8')
        self.gemini_entry.pack(fill='x', pady=(2, 10), ipady=4)

        tk.Label(api_section, text="OpenAI API Key:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9)).pack(anchor='w')
        self.openai_key_var = tk.StringVar(value=config_manager.get("openai_api_key", ""))
        self.openai_entry = tk.Entry(api_section, textvariable=self.openai_key_var, show="*", bg='#1E293B', fg='#F8FAFC', insertbackground='white', bd=0, highlightthickness=1, highlightbackground='#334155', highlightcolor='#38BDF8')
        self.openai_entry.pack(fill='x', pady=(2, 5), ipady=4)

        # Preferences Section
        pref_section = tk.LabelFrame(main_frame, text=" General Preferences ", bg='#0F172A', fg='#38BDF8', font=('Outfit', 10, 'bold'), padx=10, pady=10, bd=1, relief='solid')
        pref_section.pack(fill='x', pady=10)

        # Engine
        engine_row = tk.Frame(pref_section, bg='#0F172A')
        engine_row.pack(fill='x', pady=5)
        tk.Label(engine_row, text="AI Engine:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9), width=12, anchor='w').pack(side='left')
        self.engine_var = tk.StringVar(value=config_manager.get("engine", "gemini"))
        self.engine_menu = ttk.Combobox(engine_row, textvariable=self.engine_var, values=["gemini", "openai"], state="readonly", width=20)
        self.engine_menu.pack(side='left', padx=5)

        # Gemini Model
        model_row = tk.Frame(pref_section, bg='#0F172A')
        model_row.pack(fill='x', pady=5)
        tk.Label(model_row, text="Gemini Model:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9), width=12, anchor='w').pack(side='left')
        self.model_var = tk.StringVar(value=config_manager.get("gemini_model", "gemini-1.5-flash"))
        self.model_menu = ttk.Combobox(model_row, textvariable=self.model_var, values=["gemini-1.5-flash", "gemini-1.5-pro", "gemini-2.0-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"], state="readonly", width=20)
        self.model_menu.pack(side='left', padx=5)

        # Hotkey
        hotkey_row = tk.Frame(pref_section, bg='#0F172A')
        hotkey_row.pack(fill='x', pady=5)
        tk.Label(hotkey_row, text="Dictation Hotkey:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9), width=12, anchor='w').pack(side='left')
        self.hotkey_var = tk.StringVar(value=config_manager.get("hotkey", "F8"))
        self.hotkey_menu = ttk.Combobox(hotkey_row, textvariable=self.hotkey_var, values=["F8", "Right Alt", "Scroll Lock", "Caps Lock"], state="readonly", width=20)
        self.hotkey_menu.pack(side='left', padx=5)

        # Paste Mode
        paste_row = tk.Frame(pref_section, bg='#0F172A')
        paste_row.pack(fill='x', pady=5)
        tk.Label(paste_row, text="Output Method:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9), width=12, anchor='w').pack(side='left')
        self.paste_var = tk.StringVar(value=config_manager.get("paste_method", "clipboard"))
        self.paste_menu = ttk.Combobox(paste_row, textvariable=self.paste_var, values=["clipboard", "typing"], state="readonly", width=20)
        self.paste_menu.pack(side='left', padx=5)

        # Writing Mode
        mode_row = tk.Frame(pref_section, bg='#0F172A')
        mode_row.pack(fill='x', pady=5)
        tk.Label(mode_row, text="Correction Style:", bg='#0F172A', fg='#94A3B8', font=('Outfit', 9), width=12, anchor='w').pack(side='left')
        self.mode_var = tk.StringVar(value=config_manager.get("mode", "Standard Dictation"))
        self.mode_menu = ttk.Combobox(mode_row, textvariable=self.mode_var, values=list(SYSTEM_PROMPTS.keys()), state="readonly", width=20)
        self.mode_menu.pack(side='left', padx=5)

        # Toggle Toggles
        toggles_row = tk.Frame(pref_section, bg='#0F172A')
        toggles_row.pack(fill='x', pady=10)
        
        self.sounds_var = tk.BooleanVar(value=config_manager.get("sound_effects", True))
        self.sounds_chk = tk.Checkbutton(toggles_row, text="Play audio cues", variable=self.sounds_var, bg='#0F172A', fg='#E2E8F0', selectcolor='#1E293B', font=('Outfit', 9), activebackground='#0F172A', activeforeground='#E2E8F0')
        self.sounds_chk.pack(side='left', padx=(0, 20))

        self.hud_var = tk.BooleanVar(value=config_manager.get("show_hud", True))
        self.hud_chk = tk.Checkbutton(toggles_row, text="Show visual HUD overlay", variable=self.hud_var, bg='#0F172A', fg='#E2E8F0', selectcolor='#1E293B', font=('Outfit', 9), activebackground='#0F172A', activeforeground='#E2E8F0')
        self.hud_chk.pack(side='left')

        # Action Buttons
        btn_frame = tk.Frame(main_frame, bg='#0F172A')
        btn_frame.pack(fill='x', side='bottom', pady=(15, 0))

        save_btn = tk.Button(btn_frame, text="Save Changes", bg='#8B5CF6', fg='white', font=('Outfit', 10, 'bold'), bd=0, padx=15, pady=8, activebackground='#7C3AED', activeforeground='white', cursor='hand2', command=self.save_settings)
        save_btn.pack(side='right', padx=5)

        cancel_btn = tk.Button(btn_frame, text="Cancel", bg='#334155', fg='#E2E8F0', font=('Outfit', 10), bd=0, padx=15, pady=8, activebackground='#475569', activeforeground='#E2E8F0', cursor='hand2', command=self.destroy)
        cancel_btn.pack(side='right')

        # Apply basic style tweaks
        self.option_add('*TCombobox*Listbox.background', '#1E293B')
        self.option_add('*TCombobox*Listbox.foreground', '#F8FAFC')
        self.option_add('*TCombobox*Listbox.selectBackground', '#8B5CF6')

    def save_settings(self):
        config_manager.set("gemini_api_key", self.gemini_key_var.get())
        config_manager.set("openai_api_key", self.openai_key_var.get())
        config_manager.set("engine", self.engine_var.get())
        config_manager.set("gemini_model", self.model_var.get())
        config_manager.set("hotkey", self.hotkey_var.get())
        config_manager.set("paste_method", self.paste_var.get())
        config_manager.set("mode", self.mode_var.get())
        config_manager.set("sound_effects", self.sounds_var.get())
        config_manager.set("show_hud", self.hud_var.get())

        messagebox.showinfo("EchoType", "Settings saved successfully! Global hotkeys reloaded.")
        self.on_save()
        self.destroy()

class EchoTypeApp:
    """Core orchestrator connecting HUD, Tray, Key Listener, Audio and API Engines."""
    def __init__(self):
        # Tkinter Invisible Core Root
        self.root = tk.Tk()
        self.root.withdraw()
        
        # Modules
        self.recorder = AudioRecorder()
        self.hud = HUDOverlay(self.root)
        self.settings_win = None
        
        # State variables
        self.recording_active = False
        self.key_pressed_state = False
        self.pressed_keys_set = set()
        
        self.last_press_time = 0.0
        self.is_toggle_mode = False  # False = hold-to-speak, True = click-to-speak
        
        # Start message queue for thread safety
        self.msg_queue = queue.Queue()
        self.root.after(100, self._process_queue)
        
        # Keyboard listener
        self.keyboard_controller = keyboard.Controller()
        self.listener = None
        
        # Setup Background Systems
        self._start_keyboard_listener()
        self._setup_tray()

    def _start_keyboard_listener(self):
        if self.listener:
            self.listener.stop()
            
        self.listener = keyboard.Listener(
            on_press=self._on_key_press,
            on_release=self._on_key_release
        )
        self.listener.start()

    def _setup_tray(self):
        # Create system tray icon asynchronously
        self.tray_icon = Icon(
            "echotype",
            icon=self._create_tray_icon(),
            title="EchoType (Ready)",
            menu=Menu(
                MenuItem("Dictation Mode: Standard", lambda: self._set_mode("Standard Dictation"), checked=lambda item: config_manager.get("mode") == "Standard Dictation"),
                MenuItem("Dictation Mode: Refined Polish", lambda: self._set_mode("Refined Polish"), checked=lambda item: config_manager.get("mode") == "Refined Polish"),
                MenuItem("Dictation Mode: Code Syntax", lambda: self._set_mode("Code Syntax"), checked=lambda item: config_manager.get("mode") == "Code Syntax"),
                MenuItem("Dictation Mode: Meeting Notes", lambda: self._set_mode("Meeting Notes"), checked=lambda item: config_manager.get("mode") == "Meeting Notes"),
                Menu.SEPARATOR,
                MenuItem("Open Settings", self._open_settings),
                MenuItem("Quit EchoType", self._quit)
            )
        )
        # Run pystray in its own daemon thread
        threading.Thread(target=self.tray_icon.run, daemon=True).start()

    def _create_tray_icon(self):
        # Dynamic Pillow image for system tray
        image = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
        dc = ImageDraw.Draw(image)
        # Background gradient circle (purple to cyan)
        dc.ellipse([4, 4, 60, 60], fill='#8B5CF6')
        dc.ellipse([8, 8, 56, 56], fill='#1E1F2E')
        # Microphone symbol
        dc.rounded_rectangle([26, 16, 38, 40], radius=6, fill='#06B6D4')
        dc.arc([20, 24, 44, 42], start=0, end=180, fill='#06B6D4', width=3)
        dc.line([32, 43, 32, 52], fill='#06B6D4', width=4)
        dc.line([22, 52, 42, 52], fill='#06B6D4', width=4)
        return image

    def _set_mode(self, mode):
        config_manager.set("mode", mode)
        self.tray_icon.title = f"EchoType ({mode})"

    def _open_settings(self):
        # Make sure we don't open multiple windows
        if self.settings_win is None or not self.settings_win.winfo_exists():
            self.settings_win = SettingsGUI(self.root, self._reload_settings)
        else:
            self.settings_win.lift()

    def _reload_settings(self):
        self._start_keyboard_listener()
        current_mode = config_manager.get("mode", "Standard Dictation")
        self.tray_icon.title = f"EchoType ({current_mode})"

    def _quit(self):
        if self.listener:
            self.listener.stop()
        self.tray_icon.stop()
        self.root.quit()
        sys.exit(0)

    # Thread safety queue processor
    def _process_queue(self):
        try:
            while True:
                task, args = self.msg_queue.get_nowait()
                if task == "hud_vol":
                    if config_manager.get("show_hud", True):
                        self.hud.update_volume(args)
                elif task == "hud_recording":
                    if config_manager.get("show_hud", True):
                        self.hud.show_recording(args)
                elif task == "hud_processing":
                    if config_manager.get("show_hud", True):
                        self.hud.show_processing()
                elif task == "hud_success":
                    if config_manager.get("show_hud", True):
                        self.hud.show_success(args)
                elif task == "hud_error":
                    if config_manager.get("show_hud", True):
                        self.hud.show_error(args)
                elif task == "paste_text":
                    self._execute_paste(args)
                self.msg_queue.task_done()
        except queue.Empty:
            pass
        
        # Periodic update loop for volume visualization
        if self.recording_active:
            self.msg_queue.put(("hud_vol", self.recorder.current_volume))

        self.root.after(30, self._process_queue)

    # Keyboard key matching utility
    def _is_hotkey_match(self, key):
        configured_hotkey = config_manager.get("hotkey", "F8")
        
        if configured_hotkey == "F8":
            return key == keyboard.Key.f8
        elif configured_hotkey == "Right Alt":
            # Handles right alt (Alt_R or Alt_GR)
            return key == keyboard.Key.alt_r or getattr(key, 'name', '') == 'alt_gr'
        elif configured_hotkey == "Scroll Lock":
            return key == keyboard.Key.scroll_lock
        elif configured_hotkey == "Caps Lock":
            return key == keyboard.Key.caps_lock
        return False

    def _on_key_press(self, key):
        if not self._is_hotkey_match(key):
            return

        # Avoid repeated trigger events from OS key repeat
        if key in self.pressed_keys_set:
            return
        self.pressed_keys_set.add(key)

        now = time.time()
        self.last_press_time = now

        if self.recording_active:
            # If in toggle mode and press again, stop recording
            if self.is_toggle_mode:
                self._stop_recording_flow()
        else:
            # Start dictation recording
            self._start_recording_flow()

    def _on_key_release(self, key):
        if not self._is_hotkey_match(key):
            return

        if key in self.pressed_keys_set:
            self.pressed_keys_set.remove(key)

        # Calculate hold time duration
        press_duration = time.time() - self.last_press_time

        if self.recording_active:
            if press_duration > 0.35:
                # Hold-to-speak: released the key after a hold, stop recording
                self.is_toggle_mode = False
                self._stop_recording_flow()
            else:
                # Short press: switch to toggle mode (click-to-speak)
                self.is_toggle_mode = True

    def _start_recording_flow(self):
        self.recording_active = True
        self.is_toggle_mode = False
        SoundManager.play("start")
        
        # Start recording audio
        try:
            self.recorder.start()
            self.msg_queue.put(("hud_recording", config_manager.get("hotkey", "F8")))
            self.tray_icon.title = "EchoType (Recording...)"
        except Exception as e:
            self.recording_active = False
            self.msg_queue.put(("hud_error", f"Microphone error: {str(e)}"))
            SoundManager.play("error")

    def _stop_recording_flow(self):
        self.recording_active = False
        self.msg_queue.put(("hud_processing", None))
        self.tray_icon.title = "EchoType (Processing...)"
        
        # Get audio data and process in a background worker thread
        audio_bytes = self.recorder.stop()
        if audio_bytes:
            threading.Thread(target=self._transcribe_and_paste_worker, args=(audio_bytes,), daemon=True).start()
        else:
            self.msg_queue.put(("hud_error", "No audio captured"))
            SoundManager.play("error")

    def _transcribe_and_paste_worker(self, audio_bytes):
        try:
            # Step 1: Send API call to transcribe & polish
            refined_text = APIClient.transcribe(audio_bytes)
            
            if not refined_text:
                self.msg_queue.put(("hud_error", "Empty transcription"))
                SoundManager.play("error")
                return

            # Step 2: Check for voice shortcuts
            final_text = self._apply_voice_shortcuts(refined_text)

            # Step 3: Trigger typing/paste operation
            self.msg_queue.put(("paste_text", final_text))
            self.msg_queue.put(("hud_success", final_text))
            SoundManager.play("success")
            
        except Exception as e:
            err_str = str(e)
            print(f"Transcription worker error: {err_str}")
            self.msg_queue.put(("hud_error", err_str))
            SoundManager.play("error")
        finally:
            current_mode = config_manager.get("mode", "Standard Dictation")
            self.tray_icon.title = f"EchoType ({current_mode})"

    def _apply_voice_shortcuts(self, text):
        # Strip all standard punctuation and whitespaces from ends
        text_clean = text.lower().strip().strip('.,?!;:_-"\'')
        shortcuts = config_manager.get("voice_shortcuts", {})
        for shortcut_phrase, text_replacement in shortcuts.items():
            # Match against normalized, stripped shortcut keys
            if text_clean == shortcut_phrase.lower().strip().strip('.,?!;:_-"\''):
                return text_replacement
        return text

    def _execute_paste(self, text):
        paste_method = config_manager.get("paste_method", "clipboard")
        
        if paste_method == "clipboard":
            try:
                # Save previous clipboard
                original_clipboard = pyperclip.paste()
            except Exception:
                original_clipboard = ""

            # Copy text to clipboard
            pyperclip.copy(text)

            # Simulate Ctrl + V
            self.keyboard_controller.press(keyboard.Key.ctrl)
            self.keyboard_controller.press('v')
            self.keyboard_controller.release('v')
            self.keyboard_controller.release(keyboard.Key.ctrl)

            # Wait for OS clipboard processing, then restore original
            def restore_later():
                time.sleep(0.2)
                try:
                    pyperclip.copy(original_clipboard)
                except Exception:
                    pass
            threading.Thread(target=restore_later, daemon=True).start()
            
        elif paste_method == "typing":
            # Direct typing character-by-character (fallback)
            self.keyboard_controller.type(text)

    def run(self):
        # Run the Tkinter event loop
        self.root.mainloop()

if __name__ == '__main__':
    # Initialize and run EchoType
    app = EchoTypeApp()
    app.run()
