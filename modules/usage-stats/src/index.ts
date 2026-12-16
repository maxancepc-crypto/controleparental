import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export interface NativeUsageApp {
  packageName: string;
  appName: string;
  minutes: number;
}

export interface NativeUsageResult {
  authorized: boolean;
  date: string;
  apps: NativeUsageApp[];
}

interface NativeUsageStats {
  hasUsageAccess(): boolean;
  requestUsageAccess(): Promise<void>;
  getTodayUsage(): Promise<NativeUsageResult>;
  requestDeviceAdmin(): Promise<void>;
}

let nativeModule: NativeUsageStats | null = null;
if (Platform.OS === 'android') {
  try {
    nativeModule = requireNativeModule<NativeUsageStats>('UsageStats');
  } catch {
    nativeModule = null;
  }
}

export const isUsageStatsAvailable = (): boolean => Boolean(nativeModule);
export const hasUsageAccess = (): boolean => nativeModule?.hasUsageAccess() ?? false;
export const requestUsageAccess = async (): Promise<void> => {
  if (!nativeModule) throw new Error('La lecture d’usage est disponible uniquement dans l’application Android installée.');
  await nativeModule.requestUsageAccess();
};
export const getTodayUsage = async (): Promise<NativeUsageResult> => {
  if (!nativeModule) throw new Error('La lecture d’usage est disponible uniquement dans l’application Android installée.');
  return nativeModule.getTodayUsage();
};

export const requestDeviceAdmin = async (): Promise<void> => {
  if (!nativeModule) throw new Error('La demande administrateur est disponible uniquement dans l’application Android installée.');
  await nativeModule.requestDeviceAdmin();
};
