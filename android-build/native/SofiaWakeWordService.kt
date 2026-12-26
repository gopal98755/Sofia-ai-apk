package com.sofia.assistant

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * SofiaWakeWordService
 *
 * Background Android Foreground Service template for hands-free "Hey Sofia" wake word detection
 * using Picovoice Porcupine or openWakeWord offline ONNX inference.
 *
 * Setup steps:
 * 1. Add implementation("ai.picovoice:porcupine-android:3.0.2") OR onnxruntime-android to android/app/build.gradle.
 * 2. Place your wake word keyword file (`hey_sofia.ppn` or `hey_sofia.tflite`) in `android/app/src/main/assets/`.
 * 3. Supply your Picovoice AccessKey from local.properties / BuildConfig (never commit secrets).
 * 4. Register this service in AndroidManifest.xml with android:foregroundServiceType="microphone".
 */
class SofiaWakeWordService : Service() {

    companion object {
        const val CHANNEL_ID = "sofia_wake_word_channel"
        const val ACTION_WAKE_TRIGGERED = "com.sofia.assistant.WAKE_TRIGGERED"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        startForeground(101, buildForegroundNotification())
        // Initialize PorcupineManager / openWakeWord AudioRecord loop here:
        // PorcupineManager.Builder()
        //   .setAccessKey(BuildConfig.PICOVOICE_ACCESS_KEY)
        //   .setKeywordPath("hey_sofia.ppn")
        //   .setSensitivity(0.65f)
        //   .build(applicationContext) { keywordIndex ->
        //       if (keywordIndex == 0) bringSofiaToForeground()
        //   }.start()
    }

    private fun bringSofiaToForeground() {
        val intent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            putExtra("wakeTriggered", true)
        }
        if (intent != null) {
            startActivity(intent)
        }
        sendBroadcast(Intent(ACTION_WAKE_TRIGGERED))
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Sofia Hands-Free Wake Word",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildForegroundNotification(): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Sofia AI Active")
            .setContentText("Listening for \"Hey Sofia\" hands-free")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
