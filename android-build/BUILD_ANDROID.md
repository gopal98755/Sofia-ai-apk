# Building Sofia AI for Android (APK & AAB)

## Prerequisites
- **Node.js 20+** and npm
- **Java Development Kit (JDK 17)**
- **Android Studio / Android SDK** (API Level 34+, Build Tools, Platform Tools)
- Set `ANDROID_HOME` in your shell environment.

## Quick Build Steps

1. **Install dependencies & compile the web bundle:**
   ```bash
   npm install
   npm run build
   ```

2. **Initialize Capacitor & add the Android platform:**
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   ```

3. **Grant Android Permissions in `android/app/src/main/AndroidManifest.xml`:**
   Add these permissions for Microphone, Camera, Overlay Bubble, and Network diagnostics:
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
   <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
   ```

4. **Compile APK & AAB via Gradle:**
   ```bash
   cd android
   ./gradlew assembleDebug       # Outputs app/build/outputs/apk/debug/app-debug.apk
   ./gradlew bundleRelease       # Outputs app/build/outputs/bundle/release/app-release.aab
   ```

   Or simply run the automated script from the repository root (outputs to `src/android-outputs/sofia-ai-debug.apk` and `src/android-outputs/sofia-ai-release.aab`):
   ```bash
   bash android-build/build-android.sh
   ```

5. **Backend Server URL for Mobile Testing:**
   Set `server.url` in `capacitor.config.ts` to your deployed Cloud Run / `APP_URL` endpoint when running Live API WebSockets (`/ws/live`, `/ws/translate`) and Gemini REST routes (`/api/*`) on a physical Android device.
