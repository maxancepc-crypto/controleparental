import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { auth } from '@/lib/firebase';
import { getProfile, localDayKey, saveUsageDay } from '@/lib/data';
import { AppUsage } from '@/lib/types';
import {
  getTodayUsage,
  hasUsageAccess,
  isUsageStatsAvailable,
} from '@parental-control/usage-stats';

export const BACKGROUND_USAGE_TASK = 'family-usage-background-sync';
export const BACKGROUND_USAGE_MIN_INTERVAL_MINUTES = 15;

TaskManager.defineTask(BACKGROUND_USAGE_TASK, async () => {
  try {
    if (Platform.OS !== 'android' || !auth || !isUsageStatsAvailable() || !hasUsageAccess()) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return BackgroundTask.BackgroundTaskResult.Success;

    const profile = await getProfile(user.uid);
    if (profile?.role !== 'child' || !profile.family_id) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const result = await getTodayUsage();
    if (!result.authorized || result.date !== localDayKey()) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }

    const apps: AppUsage[] = result.apps.map((app) => ({
      package_name: app.packageName,
      app_name: app.appName,
      minutes: app.minutes,
    }));
    await saveUsageDay(profile.family_id, user.uid, apps);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function configureBackgroundUsageSync(enabled: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return false;

  try {
    const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_USAGE_TASK);
    if (!enabled || !isUsageStatsAvailable() || !hasUsageAccess()) {
      if (registered) await BackgroundTask.unregisterTaskAsync(BACKGROUND_USAGE_TASK);
      return false;
    }

    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) return false;
    if (!registered) {
      await BackgroundTask.registerTaskAsync(BACKGROUND_USAGE_TASK, {
        minimumInterval: BACKGROUND_USAGE_MIN_INTERVAL_MINUTES,
      });
    }
    return true;
  } catch {
    return false;
  }
}
