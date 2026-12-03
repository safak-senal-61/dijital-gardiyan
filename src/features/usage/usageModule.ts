import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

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
  getBlockingPermissionStatus?: () => Promise<UsagePermissionStatus>;
  requestBlockingPermission?: () => Promise<void>;
  syncBlockingRules?: (rulesJson: string) => Promise<void>;
  startFocusBlock?: (blockedApps: string[], durationSeconds: number) => Promise<boolean>;
  stopFocusBlock?: () => Promise<void>;
  getFocusLockStatus?: () => Promise<FocusLockStatus>;
  setShakePeekEnabled?: (enabled: boolean) => Promise<void>;
  getTodaySocialStats?: () => Promise<SocialStatsSnapshot>;
  openAppDetails?: () => Promise<void>;
  getBackgroundStatus?: () => Promise<UsagePermissionStatus>;
  requestBackgroundPermission?: () => Promise<void>;
  startGuardian?: () => Promise<void>;
  startUseCycle?: (apps: string[], useSeconds: number, lockSeconds: number) => Promise<UseCycleStartResult>;
  getUseCycles?: () => Promise<UseCycle[]>;
  stopUseCycle?: (pkg: string | null) => Promise<void>;
  getProtectionStatus?: () => Promise<ProtectionStatus>;
  openAccessibilitySettings?: () => Promise<void>;
  restartProtection?: () => Promise<boolean>;
  hasParentPin?: () => Promise<boolean>;
  setParentPin?: (pin: string) => Promise<void>;
  verifyParentPin?: (pin: string) => Promise<boolean>;
};

export type UseCycle = {
  appIdentifier: string;
  displayName: string;
  useSeconds: number;
  lockSeconds: number;
  usedSeconds: number;
  lockedUntilMs: number;
};

export type ProtectionStatus = {
  usageAccess: boolean;
  accessibilityEnabled: boolean;
  serviceRunning: boolean;
  serviceHealthy: boolean;
  lastHeartbeatMs: number;
  heartbeatAgeMs: number;
  batteryUnrestricted: boolean;
  notificationsAllowed: boolean;
  sdkInt: number;
};

export type FocusLockStatus = {
  active: boolean;
  endEpochMs: number;
  apps: string[];
  appNames?: string[];
  accessibilityEnabled: boolean;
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

// Expo modülleri NativeModules içinde görünmez; requireOptionalNativeModule ile alınır.
const native = requireOptionalNativeModule<UsageStatsNativeModule>('UsageStats') ?? undefined;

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

export async function getBlockingPermissionStatus(): Promise<UsagePermissionStatus> {
  if (!native?.getBlockingPermissionStatus) return 'unavailable';
  return native.getBlockingPermissionStatus();
}

export async function requestBlockingPermission(): Promise<boolean> {
  if (!native?.requestBlockingPermission) return false;
  await native.requestBlockingPermission();
  return (await getBlockingPermissionStatus()) === 'granted';
}

export async function syncBlockingRules(rules: unknown[]): Promise<void> {
  if (!native?.syncBlockingRules) return;
  await native.syncBlockingRules(JSON.stringify(rules));
}

export async function startFocusBlock(blockedApps: string[], durationSeconds: number): Promise<boolean> {
  if (!native?.startFocusBlock) return false;
  return native.startFocusBlock(blockedApps, durationSeconds);
}

export async function stopFocusBlock(): Promise<void> {
  if (!native?.stopFocusBlock) return;
  await native.stopFocusBlock();
}

export async function getFocusLockStatus(): Promise<FocusLockStatus | null> {
  if (!native?.getFocusLockStatus) return null;
  return native.getFocusLockStatus();
}

export async function getProtectionStatus(): Promise<ProtectionStatus | null> {
  if (!native?.getProtectionStatus) return null;
  return native.getProtectionStatus();
}

export async function openAccessibilitySettings(): Promise<void> {
  await native?.openAccessibilitySettings?.();
}

export async function restartProtection(): Promise<boolean> {
  if (!native?.restartProtection) return false;
  return native.restartProtection();
}

export async function setShakePeekEnabled(enabled: boolean): Promise<void> {
  if (!native?.setShakePeekEnabled) return;
  await native.setShakePeekEnabled(enabled);
}

export async function getTodaySocialStats(): Promise<SocialStatsSnapshot | null> {
  if (!native?.getTodaySocialStats) return null;
  return native.getTodaySocialStats();
}

export async function openAppDetails(): Promise<void> {
  await native?.openAppDetails?.();
}

export async function getBackgroundStatus(): Promise<UsagePermissionStatus> {
  if (!native?.getBackgroundStatus) return 'unavailable';
  return native.getBackgroundStatus();
}

export async function requestBackgroundPermission(): Promise<void> {
  await native?.requestBackgroundPermission?.();
}

export async function startGuardian(): Promise<void> {
  await native?.startGuardian?.();
}

/**
 * Döngü başlatma sonucu.
 *  ok              : döngü kaydedildi ve kilit servisi çalışıyor
 *  service_stopped : döngü kaydedildi, sayaç işliyor ama erişilebilirlik
 *                    servisi şu anda canlı değil (kilit ekranı gösterilemez)
 *  no_accessibility: erişilebilirlik izni hiç verilmemiş
 *  error           : native taraf beklenmeyen bir değer döndürdü
 */
export type UseCycleStartResult = 'ok' | 'service_stopped' | 'no_accessibility' | 'error';

export async function startUseCycle(
  apps: string[],
  useSeconds: number,
  lockSeconds: number,
): Promise<UseCycleStartResult> {
  if (!native?.startUseCycle) return 'error';
  const result = await native.startUseCycle(apps, useSeconds, lockSeconds);
  if (result === 'ok' || result === 'service_stopped' || result === 'no_accessibility') return result;
  // Eski native sürümler boolean döndürür; geriye dönük uyumluluk.
  return (result as unknown) === true ? 'ok' : 'error';
}

export async function getUseCycles(): Promise<UseCycle[]> {
  if (!native?.getUseCycles) return [];
  return native.getUseCycles();
}

export async function stopUseCycle(pkg: string | null): Promise<void> {
  await native?.stopUseCycle?.(pkg);
}

export async function hasParentPin(): Promise<boolean> {
  return (await native?.hasParentPin?.()) ?? false;
}

export async function setParentPin(pin: string): Promise<void> {
  await native?.setParentPin?.(pin);
}

export async function verifyParentPin(pin: string): Promise<boolean> {
  return (await native?.verifyParentPin?.(pin)) ?? true;
}

export function toAppUsageRows(day: DayUsage | null): AppUsageEntry[] {
  if (!day) return [];
  return [...day.apps].sort((a, b) => b.durationSeconds - a.durationSeconds);
}

export type { AppUsageEntry, DayUsage, UsagePermissionStatus };
