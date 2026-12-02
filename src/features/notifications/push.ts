import { Platform } from 'react-native';

import { env } from '@/lib/env';

type OneSignalModule = typeof import('react-native-onesignal');

let initialized = false;

function loadOneSignal(): OneSignalModule['OneSignal'] | null {
  if (Platform.OS === 'web' || !env.oneSignalAppId) return null;
  try {
    // Dinamik yükleme: Expo Go veya web önizlemesinde native modül yoksa çökmez.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-onesignal') as OneSignalModule;
    return mod?.OneSignal ?? null;
  } catch {
    return null;
  }
}

/** OneSignal örneği (varsa). Dokunma dinleyicisi bu erişimi kullanır. */
export function getOneSignal(): OneSignalModule['OneSignal'] | null {
  const os = loadOneSignal();
  if (!os) return null;
  if (!initialized) initOneSignal();
  return os;
}

/**
 * OneSignal SDK'sını uygulama açılışında bir kez başlatır.
 * Ayrıca `expo-notifications` ön plan bildirim gösterimini ayarlar.
 */
export function initOneSignal(): boolean {
  if (Platform.OS === 'web') return false;

  if (!initialized) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Notifications = require('expo-notifications') as typeof import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: false,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {
      // expo-notifications web veya kısıtlı ortamda yoksa sessiz geç.
    }
  }

  const os = loadOneSignal();
  if (!os) return false;
  if (!initialized) {
    os.initialize(env.oneSignalAppId);
    initialized = true;
  }
  return true;
}

/** Oturum açan kullanıcıyı OneSignal externalId ile eşler; çıkışta temizler. */
export function identifyPushUser(userId: string | null): void {
  const os = loadOneSignal();
  if (!os) return;
  if (!initialized) initOneSignal();
  if (userId) {
    os.login(userId);
  } else {
    os.logout();
  }
}

/** Push bildirimi izni ister (Android 13+ POST_NOTIFICATIONS ve iOS APNs). */
export async function requestPushPermission(): Promise<boolean> {
  const os = loadOneSignal();
  if (os) {
    if (!initialized) initOneSignal();
    return os.Notifications.requestPermission(true);
  }
  if (Platform.OS === 'web') return false;
  try {
    const Notifications = await import('expo-notifications');
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

export async function getPushPermissionStatus(): Promise<boolean> {
  const os = loadOneSignal();
  if (os) {
    if (!initialized) initOneSignal();
    return os.Notifications.getPermissionAsync();
  }
  if (Platform.OS === 'web') return false;
  try {
    const Notifications = await import('expo-notifications');
    const current = await Notifications.getPermissionsAsync();
    return current.granted;
  } catch {
    return false;
  }
}
