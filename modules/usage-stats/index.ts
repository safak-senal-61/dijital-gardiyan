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

export type SocialStatsSnapshot = {
  date: string;
  totalScrolls: number;
  totalTransitions: number;
  lastScrollAtMs?: number;
  byApp: {
    packageName: string;
    displayName: string;
    scrolls: number;
    transitions: number;
  }[];
};

export type NativeUsageStatsModule = {
  getPermissionStatus(): Promise<'granted' | 'denied' | 'unavailable'>;
  requestUsagePermission(): Promise<void>;
  getInstalledApps(): Promise<{ appIdentifier: string; displayName: string; iconUri?: string | null }[]>;
  getTodayUsage(): Promise<NativeDayUsage>;
  getUsageByDate(date: string): Promise<NativeDayUsage>;
  getWeeklyUsage(): Promise<NativeDayUsage[]>;
  getBlockingPermissionStatus(): Promise<'granted' | 'denied' | 'unavailable'>;
  requestBlockingPermission(): Promise<void>;
  syncBlockingRules(rulesJson: string): Promise<void>;
  startFocusBlock(blockedApps: string[], durationSeconds: number): Promise<boolean>;
  stopFocusBlock(): Promise<void>;
  getFocusLockStatus(): Promise<{ active: boolean; endEpochMs: number; apps: string[]; accessibilityEnabled: boolean }>;
  setShakePeekEnabled(enabled: boolean): Promise<void>;
  getTodaySocialStats(): Promise<SocialStatsSnapshot>;
};

export default requireNativeModule<NativeUsageStatsModule>('UsageStats');
