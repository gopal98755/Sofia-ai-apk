#!/usr/bin/env bash
set -euo pipefail

echo "============================================"
echo " Sofia AI — Android APK & AAB Build Script"
echo "============================================"

# 1. Build production web bundle into dist/
npm install
npm run build

# 2. Install Capacitor Android runtime if not present
if [ ! -d "node_modules/@capacitor/android" ]; then
  npm install @capacitor/core @capacitor/cli @capacitor/android
fi

# 3. Initialize Android Gradle project if missing
if [ ! -d "android" ]; then
  npx cap add android
fi

# 4. Sync web assets & plugins
npx cap sync android

# 5. Build Debug APK & Release AAB via Gradle
cd android
chmod +x gradlew
./gradlew assembleDebug
./gradlew bundleRelease

mkdir -p ../sre ../src/android-outputs
cp app/build/outputs/apk/debug/app-debug.apk ../sre/sofia-ai-debug.apk
cp app/build/outputs/bundle/release/app-release.aab ../sre/sofia-ai-release.aab
cp app/build/outputs/apk/debug/app-debug.apk ../src/android-outputs/sofia-ai-debug.apk
cp app/build/outputs/bundle/release/app-release.aab ../src/android-outputs/sofia-ai-release.aab

echo ""
echo "Build complete!"
echo "APK copied to: sre/sofia-ai-debug.apk"
echo "AAB copied to: sre/sofia-ai-release.aab"
