import { requireNativeModule } from 'expo-modules-core';

/**
 * Native kullanım istatistikleri modülü.
 * Expo Go'da bulunmaz; development build / prebuild ile derlenir.
 */
export type NativeDayUsage = {
  date: string;
  totalSeconds: number;
  apps: {
    appIdentifier: string;
    displayName: string;
    durationSeconds: number;
    category: string;
  }[];
  hourlySeconds: number[];
};

export type NativeUsageStatsModule = {
  getPermissionStatus(): Promise<'granted' | 'denied' | 'unavailable'>;
  requestUsagePermission(): Promise<void>;
  getInstalledApps(): Promise<{ appIdentifier: string; displayName: string; iconUri?: string | null }[]>;
  getTodayUsage(): Promise<NativeDayUsage>;
  getUsageByDate(date: string): Promise<NativeDayUsage>;
  getWeeklyUsage(): Promise<NativeDayUsage[]>;
};

export default requireNativeModule<NativeUsageStatsModule>('UsageStats');
