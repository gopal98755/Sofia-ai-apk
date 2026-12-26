package com.sofia.assistant

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.provider.AlarmClock
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * SofiaDevicePlugin
 *
 * Capacitor Android native bridge giving Sofia direct control over installed Android apps,
 * system flashlight, Do Not Disturb, alarms, dialer, and WhatsApp/SMS intents.
 */
@CapacitorPlugin(name = "SofiaDevice")
class SofiaDevicePlugin : Plugin() {

    @PluginMethod
    fun toggleFlashlight(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        try {
            val camManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
            val cameraId = camManager.cameraIdList.firstOrNull()
            if (cameraId != null) {
                camManager.setTorchMode(cameraId, enabled)
            }
            call.resolve(JSObject().put("flashlight", enabled))
        } catch (e: Exception) {
            call.reject("Unable to control torch: ${e.message}")
        }
    }

    @PluginMethod
    fun openApp(call: PluginCall) {
        val packageMap = mapOf(
            "youtube" to "com.google.android.youtube",
            "spotify" to "com.spotify.music",
            "whatsapp" to "com.whatsapp",
            "maps" to "com.google.android.apps.maps",
            "gmail" to "com.google.android.gm"
        )
        val appName = (call.getString("appName") ?: "").lowercase()
        val pkg = packageMap[appName] ?: appName
        val launch = context.packageManager.getLaunchIntentForPackage(pkg)
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(launch)
            call.resolve(JSObject().put("launched", pkg))
        } else {
            call.reject("App not installed: $appName")
        }
    }

    @PluginMethod
    fun setNativeAlarm(call: PluginCall) {
        val hour = call.getInt("hour") ?: 7
        val minute = call.getInt("minute") ?: 0
        val label = call.getString("label") ?: "Sofia Alarm"
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("scheduled", "$hour:$minute"))
    }

    @PluginMethod
    fun setDnd(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm.isNotificationPolicyAccessGranted) {
            nm.setInterruptionFilter(
                if (enabled) NotificationManager.INTERRUPTION_FILTER_PRIORITY
                else NotificationManager.INTERRUPTION_FILTER_ALL
            )
            call.resolve(JSObject().put("dnd", enabled))
        } else {
            call.reject("Notification Policy Access permission required in Android Settings")
        }
    }

    @PluginMethod
    fun dialNumber(call: PluginCall) {
        val number = call.getString("number") ?: ""
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve(JSObject().put("dialed", number))
    }
}
