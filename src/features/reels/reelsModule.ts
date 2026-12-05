import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

/**
 * Instagram Reels native köprüsü.
 *
 * Tespit/sayım/limit tamamen Kotlin tarafında çalışır; bu dosya yalnızca
 * ayar, özet ve tanılama okur. Native modül yoksa (iOS, Expo Go, web) uydurma
 * sayaç üretilmez; ekran "kullanılamıyor" durumunu gösterir.
 */

export type ReelsSettings = {
  trackingEnabled: boolean;
  enforcementEnabled: boolean;
  dailyLimit: number;
  breakMinutes: number;
  warningThresholdPercent: number;
  weekdayLimits: Record<string, number>;
};

export type ReelsLimitDecision = {
  limit: number;
  consumed: number;
  remaining: number;
  percent: number;
  warning: boolean;
  reached: boolean;
  blocked: boolean;
  breakEndMs: number;
  breakMinutes: number;
  releasedForToday: boolean;
  reason: string;
};

export type ReelsDiagnostics = {
  available: boolean;
  serviceRunning: boolean;
  inReels: boolean;
  screenConfidence: number;
  state: string;
  lastReason: string;
  lastObservationAtMs: number;
  lastCountAtMs: number;
  lastCountedIndex: number;
  pagerIndex: number | null;
  observationAgeMs: number;
};

export type ReelsPermissions = {
  accessibilityEnabled: boolean;
  serviceRunning: boolean;
  serviceHealthy: boolean;
  lastHeartbeatMs: number;
  heartbeatAgeMs: number;
  notificationsAllowed: boolean;
  batteryUnrestricted: boolean;
  instagramInstalled: boolean;
  trackingEnabled: boolean;
  enforcementEnabled: boolean;
  instagramPackage: string;
  sdkInt: number;
};

export type ReelsToday = {
  date: string;
  totalReels: number;
  instagramDurationMs: number;
  reelsDurationMs: number;
  sessionCount: number;
};

export type ReelsWeekly = {
  totalReels: number;
  totalReelsDurationMs: number;
  totalSessions: number;
  dailyAverage: number;
  days: { date: string; totalReels: number; reelsDurationMs: number }[];
};

export type ReelsMonthly = {
  month: string;
  totalReels: number;
  totalReelsDurationMs: number;
  totalSessions: number;
  activeDays: number;
};

export type ReelsSession = {
  id: number;
  startMs: number;
  endMs: number;
  reelsCount: number;
  durationMs: number;
};

export type ReelsDashboard = {
  today: ReelsToday;
  settings: ReelsSettings;
  decision: ReelsLimitDecision;
  diagnostics: ReelsDiagnostics;
  weekly: ReelsWeekly | null;
  monthly: ReelsMonthly | null;
  sessions: ReelsSession[];
  permissions: ReelsPermissions;
};

export type ReelsDetectionLogEntry = {
  id: number;
  timestampMs: number;
  eventType: string;
  confidence: number;
  result: string;
};

export type ReelsCountEvent = {
  totalToday: number;
  confidence: number;
  reason: string;
  timestampMs: number;
};

export type ReelsStateEvent = {
  inReels: boolean;
  confidence: number;
  timestampMs: number;
};

type EventSubscription = { remove(): void };

type ReelsNativeModule = {
  getReelsSettings(): Promise<ReelsSettings>;
  setReelsSettings(settingsJson: string): Promise<ReelsSettings>;
  setReelsTrackingEnabled(enabled: boolean): Promise<ReelsSettings>;
  setReelsEnforcementEnabled(enabled: boolean): Promise<ReelsSettings>;
  getReelsToday(): Promise<{
    date: string;
    totalReels: number;
    instagramDurationMs: number;
    reelsDurationMs: number;
    sessionCount: number;
    settings: ReelsSettings;
    decision: ReelsLimitDecision;
    diagnostics: ReelsDiagnostics;
  }>;
  getReelsDashboard(): Promise<ReelsDashboard>;
  getReelsHistory(days: number): Promise<{ date: string; totalReels: number; reelsDurationMs: number }[]>;
  getReelsDiagnostics(): Promise<ReelsDiagnostics>;
  getReelsDetectionLog(limit: number): Promise<ReelsDetectionLogEntry[]>;
  resetReelsToday(): Promise<{ date: string; totalReels: number }>;
  getReelsPermissionStatus(): Promise<ReelsPermissions>;
  openReelsAccessibilitySettings(): Promise<void>;
  openReelsNotificationSettings(): Promise<void>;
  addListener(event: 'onReelsCount', listener: (event: ReelsCountEvent) => void): EventSubscription;
  addListener(event: 'onReelsState', listener: (event: ReelsStateEvent) => void): EventSubscription;
};

const native = Platform.OS === 'android'
  ? requireOptionalNativeModule<ReelsNativeModule>('ReelsTracking') ?? undefined
  : undefined;

export const isReelsNativeAvailable = Boolean(native);

export async function getReelsSettings(): Promise<ReelsSettings | null> {
  if (!native) return null;
  return native.getReelsSettings();
}

/** Kısmi güncelleme: verilmeyen alanlar native tarafta korunur. */
export async function setReelsSettings(patch: Partial<ReelsSettings>): Promise<ReelsSettings | null> {
  if (!native) return null;
  return native.setReelsSettings(JSON.stringify(patch));
}

export async function setReelsTrackingEnabled(enabled: boolean): Promise<ReelsSettings | null> {
  if (!native) return null;
  return native.setReelsTrackingEnabled(enabled);
}

export async function setReelsEnforcementEnabled(enabled: boolean): Promise<ReelsSettings | null> {
  if (!native) return null;
  return native.setReelsEnforcementEnabled(enabled);
}

export async function getReelsDashboard(): Promise<ReelsDashboard | null> {
  if (!native) return null;
  return native.getReelsDashboard();
}

export async function getReelsToday(): Promise<ReelsDashboard['today'] & {
  settings: ReelsSettings;
  decision: ReelsLimitDecision;
  diagnostics: ReelsDiagnostics;
} | null> {
  if (!native) return null;
  return native.getReelsToday();
}

export async function getReelsHistory(days = 30): Promise<{ date: string; totalReels: number; reelsDurationMs: number }[]> {
  if (!native) return [];
  return native.getReelsHistory(days);
}

export async function getReelsDiagnostics(): Promise<ReelsDiagnostics | null> {
  if (!native) return null;
  return native.getReelsDiagnostics();
}

export async function getReelsDetectionLog(limit = 30): Promise<ReelsDetectionLogEntry[]> {
  if (!native) return [];
  return native.getReelsDetectionLog(limit);
}

export async function resetReelsToday(): Promise<void> {
  await native?.resetReelsToday();
}

export async function getReelsPermissionStatus(): Promise<ReelsPermissions | null> {
  if (!native) return null;
  return native.getReelsPermissionStatus();
}

export async function openReelsAccessibilitySettings(): Promise<void> {
  await native?.openReelsAccessibilitySettings();
}

export async function openReelsNotificationSettings(): Promise<void> {
  await native?.openReelsNotificationSettings();
}

const noopSubscription: EventSubscription = { remove: () => {} };

export function addReelsCountListener(listener: (event: ReelsCountEvent) => void): EventSubscription {
  if (!native) return noopSubscription;
  return native.addListener('onReelsCount', listener);
}

export function addReelsStateListener(listener: (event: ReelsStateEvent) => void): EventSubscription {
  if (!native) return noopSubscription;
  return native.addListener('onReelsState', listener);
}
