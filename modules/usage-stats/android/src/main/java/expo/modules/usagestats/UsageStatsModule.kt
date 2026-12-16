package expo.modules.usagestats

import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

class UsageStatsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("UsageStats")

    Function("hasUsageAccess") {
      val context = appContext.reactContext ?: return@Function false
      hasUsageAccess(context)
    }

    AsyncFunction("requestUsageAccess") {
      val context = appContext.reactContext ?: throw IllegalStateException("Application Android indisponible")
      context.startActivity(
        Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    AsyncFunction("requestDeviceAdmin") {
      val context = appContext.reactContext ?: throw IllegalStateException("Application Android indisponible")
      val admin = ComponentName(context, ParentalControlDeviceAdminReceiver::class.java)
      val policyManager = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
      if (!policyManager.isAdminActive(admin)) {
        context.startActivity(
          Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin)
            .putExtra(
              DevicePolicyManager.EXTRA_ADD_EXPLANATION,
              context.getString(R.string.device_admin_add_explanation),
            )
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }

    AsyncFunction("getTodayUsage") {
      val context = appContext.reactContext ?: throw IllegalStateException("Application Android indisponible")
      if (!hasUsageAccess(context)) {
        return@AsyncFunction mapOf("authorized" to false, "date" to "", "apps" to emptyList<Map<String, Any>>())
      }

      val now = System.currentTimeMillis()
      val start = Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }.timeInMillis
      val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val grouped = manager.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, now)
        .orEmpty()
        .filter { it.totalTimeInForeground >= 60_000L && it.packageName != context.packageName }
        .groupBy { it.packageName }
        .mapNotNull { (packageName, stats) ->
          val totalMinutes = stats.sumOf { it.totalTimeInForeground } / 60_000L
          if (totalMinutes <= 0L) return@mapNotNull null
          val label = try {
            val appInfo = context.packageManager.getApplicationInfo(packageName, 0)
            context.packageManager.getApplicationLabel(appInfo).toString()
          } catch (_: Exception) {
            packageName.substringAfterLast('.')
          }
          mapOf(
            "packageName" to packageName,
            "appName" to label,
            "minutes" to totalMinutes.toInt(),
          )
        }
        .sortedByDescending { (it["minutes"] as Int) }
        .take(30)

      val date = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Calendar.getInstance().time)
      mapOf("authorized" to true, "date" to date, "apps" to grouped)
    }
  }

  private fun hasUsageAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    return appOps.checkOpNoThrow(
      AppOpsManager.OPSTR_GET_USAGE_STATS,
      Process.myUid(),
      context.packageName,
    ) == AppOpsManager.MODE_ALLOWED
  }
}
