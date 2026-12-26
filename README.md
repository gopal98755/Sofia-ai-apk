# Sofia AI — Personal Android AI Assistant & Life OS

Sofia AI is a full-stack, JARVIS-inspired personal AI voice assistant built with React, TypeScript, Tailwind CSS, Express + WebSockets, `@google/genai` (Gemini Live API & Interactions API), and Capacitor for Android APK/AAB packaging.

## Core Capabilities

1. **Hands-Free Wake Word ("Hey Sofia")**:
   - Browser Web Speech continuous listener (`src/services/wakeWordService.ts`) with chime activation.
   - Native Android Foreground Service template (`android-build/native/SofiaWakeWordService.kt`) for Picovoice Porcupine / openWakeWord offline detection.
2. **Full-Duplex Barge-In & Smart Turn Detection (VAD)**:
   - Real-time energy + zero-crossing rate (ZCR) voice activity detection with configurable pause hangover (`0.7s`–`2.2s`) in `src/services/audioService.ts`.
   - Immediate audio playback cancellation the moment the user interrupts.
3. **Ultra-Low-Latency Streaming**:
   - Dual 16kHz PCM mic uplink / 24kHz PCM gapless playback over `/ws/live` (`gemini-4-live`) plus SSE streaming via `/api/chat/stream`.
4. **Multilingual Voice Studio (English, Bengali, Hindi & Banglish)**:
   - 6 female voice profiles (`Sofia`, `Riya`, `Ananya`, `Maya`, `Ishani`, `Zoya`) with Pitch, Speed, and Warmth DSP tuning and Whisper Mode.
5. **Long-Term Persistent Memory & Life Note Vault**:
   - Stores your name, preferred language, remembered facts, auto-linked Life Notes, Smart Clipboard, Mood Timeline, and Event Reminders locally (`localStorage` + `IndexedDB`).
6. **Multimodal Vision, OCR & Live Earphone Translator**:
   - Live Camera feed, Screen Reader, explicit **Read Text (OCR)** button, and Speech-to-Speech Live Translator (`/ws/translate`).
7. **Live Internet Search, Android Device Controls & Smart Home**:
   - Grounded `google_search` for news/weather, plus tool calls for `openApp`, `sendMessage`, `makeCall`, `playYouTubeOrMusic`, `smartHomeControl`, `setAlarm`, `adjustDeviceControl`, and `toggleSystemSetting`.
   - Native Android Capacitor plugin template in `android-build/native/SofiaDevicePlugin.kt`.
8. **Proactive Mode & 4-State Holographic Orb**:
   - Reactive Canvas Orb clearly animating **Idle**, **Listening**, **Thinking**, and **Speaking** states, plus proactive reminders and battery advisories.

---

## Where to Place API Keys (Security Note)

API keys are strictly server-side and **must never** be placed in frontend code or committed to Git.

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Add your Gemini API key inside `.env` (or in your hosting platform's Secrets panel):
   ```env
   GEMINI_API_KEY="your_gemini_api_key_here"
   PORT=3000
   ```
3. *(Optional for Native Android Wake Word)*: Add `PICOVOICE_ACCESS_KEY` to `android/local.properties` when compiling with Porcupine in `SofiaWakeWordService.kt`.

---

## Local Web Development

```bash
npm install
npm run dev
```

The Express API/WebSocket server and Vite frontend run together on `http://localhost:3000`.

---

## Building the Android APK & AAB (`src/android-outputs/`)

> **Important**: Compiling Android `.apk` and `.aab` binaries requires **Node.js 20+**, **Java JDK 17**, and the **Android SDK (`ANDROID_HOME`)** installed on your local machine or CI runner.

Run the automated Capacitor + Gradle script from the project root:

```bash
chmod +x android-build/build-android.sh
bash android-build/build-android.sh
```

Or run each step manually:

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android

cd android
./gradlew assembleDebug
./gradlew bundleRelease
mkdir -p ../src/android-outputs
cp app/build/outputs/apk/debug/app-debug.apk ../src/android-outputs/sofia-ai-debug.apk
cp app/build/outputs/bundle/release/app-release.aab ../src/android-outputs/sofia-ai-release.aab
```

Once built on a machine with the Android SDK, your installable files appear at:
- `src/android-outputs/sofia-ai-debug.apk`
- `src/android-outputs/sofia-ai-release.aab`
