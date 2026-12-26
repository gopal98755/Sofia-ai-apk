# `sre/` — Sofia AI Android APK & AAB Output Folder

এই ফোল্ডারেই Sofia AI-এর আসল installable Android `.apk` ও `.aab` ফাইল সেভ হবে।

এই AI Studio cloud sandbox-এ **Java JDK 17** ও **Android SDK** ইনস্টল করা নেই, তাই সরাসরি এই সার্ভারে `.apk` compile করা সম্ভব নয় (ভুয়া বা empty APK ফাইল মোবাইলে install হবে না)।

## আসল `sofia-ai-debug.apk` এই `sre/` ফোল্ডারে তৈরি করার ২টি উপায়:

### ১) নিজের কম্পিউটারে (Android Studio / JDK 17 থাকলে)
প্রজেক্ট রুট থেকে নিচের কমান্ডটি চালান:
```bash
bash android-build/build-android.sh
```
Build শেষ হলে এখানে চলে আসবে:
- `sre/sofia-ai-debug.apk`
- `sre/sofia-ai-release.aab`

### ২) Android Studio ছাড়াই GitHub Actions দিয়ে (সবচেয়ে সহজ)
প্রজেক্টটি GitHub-এ push করে **Actions → Build Sofia Android APK** রান করুন—GitHub-এর cloud runner অটোমেটিক `sofia-ai-debug.apk` ও `sofia-ai-release.aab` তৈরি করে ডাউনলোডের জন্য Artifact হিসেবে দিয়ে দেবে।
