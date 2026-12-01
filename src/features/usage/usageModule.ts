import { NativeModules, Platform } from 'react-native';

import type { AppUsageEntry, DayUsage, UsagePermissionStatus } from './types';

/**
 * Native köprü. Modül yoksa uydurma veri üretmez; `available: false` döner.
 * Android: modules/usage-stats (Kotlin / UsageStatsManager)
 * iOS: modules/usage-stats (Swift / FamilyControls + DeviceActivity)
 */
type UsageStatsNativeModule = {
  getPermissionStatus(): Promise<UsagePermissionStatus>;
  requestUsagePermission(): Promise<void>;
  getInstalledApps(): Promise<{ appIdentifier: string; displayName: string; iconUri?: string | null }[]>;
  getTodayUsage(): Promise<DayUsage>;
  getUsageByDate(date: string): Promise<DayUsage>;
  getWeeklyUsage(): Promise<DayUsage[]>;
};

const native = (NativeModules.UsageStats ?? NativeModules.UsageStatsModule) as UsageStatsNativeModule | undefined;

export const isNativeUsageAvailable = Boolean(native);

export async function getPermissionStatus(): Promise<UsagePermissionStatus> {
  if (!native) return 'unavailable';
  if (Platform.OS === 'ios') {
    // iOS'ta FamilyControls yetkilendirmesi ayrı bir akışla sorulur.
    return native.getPermissionStatus();
  }
  return native.getPermissionStatus();
}

export async function requestUsagePermission(): Promise<boolean> {
  if (!native) return false;
  await native.requestUsagePermission();
  return (await native.getPermissionStatus()) === 'granted';
}

export async function getInstalledApps(): Promise<{ appIdentifier: string; displayName: string; iconUri?: string | null }[]> {
  if (!native) return [];
  return native.getInstalledApps();
}

export async function getTodayUsage(): Promise<DayUsage | null> {
  if (!native) return null;
  return native.getTodayUsage();
}

export async function getWeeklyUsage(): Promise<DayUsage[] | null> {
  if (!native) return null;
  return native.getWeeklyUsage();
}

export function toAppUsageRows(day: DayUsage | null): AppUsageEntry[] {
  if (!day) return [];
  return [...day.apps].sort((a, b) => b.durationSeconds - a.durationSeconds);
}

export type { AppUsageEntry, DayUsage, UsagePermissionStatus };
