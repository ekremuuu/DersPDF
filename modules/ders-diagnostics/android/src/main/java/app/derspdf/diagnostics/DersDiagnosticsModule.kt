package app.derspdf.diagnostics

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DersDiagnosticsModule : Module() {
  private var offered = 0L
  override fun definition() = ModuleDefinition {
    Name("DersDiagnostics")
    Function("start") { true }
    Function("previousCrash") {
      val ctx = appContext.reactContext
      if (ctx == null || Build.VERSION.SDK_INT < 30) return@Function null
      val manager = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val last = manager.getHistoricalProcessExitReasons(ctx.packageName, 0, 10).firstOrNull { it.processName == ctx.packageName } ?: return@Function null
      val seen = ctx.getSharedPreferences("ders-diagnostics", Context.MODE_PRIVATE).getLong("seen", 0L)
      val reason = when (last.reason) {
        ApplicationExitInfo.REASON_CRASH -> "Uygulama hatası"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "Native çökme"
        ApplicationExitInfo.REASON_ANR -> "Uygulama yanıt vermedi"
        else -> return@Function null
      }
      if (last.timestamp <= seen) return@Function null
      offered = last.timestamp
      "Android API ${Build.VERSION.SDK_INT} · $reason · ${java.util.Date(offered)} · exit ${last.status}"
    }
    Function("clearCrash") {
      appContext.reactContext?.getSharedPreferences("ders-diagnostics", Context.MODE_PRIVATE)?.edit()?.putLong("seen", offered)?.apply()
      true
    }
  }
}
