import { router } from 'expo-router';
import { Platform } from 'react-native';

import { getOneSignal } from './push';
import { resolveNotificationTarget } from './targets';

/**
 * Bildirime dokunma yönlendirmesi.
 *
 * İki kaynak var ve ikisi de aynı hedef çözümleyicisini kullanır:
 *  1. Cihazda zamanlanan yerel bildirimler (`expo-notifications`)
 *  2. OneSignal push'ları (uygulama kapalıyken gelen dahil)
 *
 * Aynı bildirim iki kanaldan da gelebilir; kısa süreli bir imza kümesi
 * çift yönlendirmeyi engeller. Tanınmayan veri gelirse hiçbir yere
 * gidilmez, uygulama açık kaldığı yerde devam eder.
 */

const DEDUPE_WINDOW_MS = 4_000;
const handled = new Map<string, number>();

function prune(now: number): void {
  for (const [key, at] of handled) {
    if (now - at > DEDUPE_WINDOW_MS) handled.delete(key);
  }
}

function alreadyHandled(key: string): boolean {
  const now = Date.now();
  prune(now);
  const previous = handled.get(key);
  if (previous !== undefined && now - previous <= DEDUPE_WINDOW_MS) return true;
  handled.set(key, now);
  return false;
}

function navigate(target: string, attempt = 0): void {
  try {
    router.push(target as never);
  } catch {
    // Yönlendirici henüz hazır değilse kısa bir gecikmeyle bir kez daha dene.
    // Yönlendirici (özellikle soğuk açılışta) henüz hazır olmayabilir: birkaç
    // kez, artan aralıklarla denenir. Önceden tek denemeydi ve bildirime
    // dokunulduğunda uygulama ana ekranda kalabiliyordu.
    if (attempt < 6) {
      setTimeout(() => navigate(target, attempt + 1), 250 + attempt * 200);
    }
  }
}

/**
 * Bildirim verisini çözer ve gerekirse yönlendirir.
 * Dönen değer gidilen yol (yönlendirme yoksa `null`) — testler ve günlük için.
 */
export function openNotificationPayload(payload: unknown, id?: string): string | null {
  const target = resolveNotificationTarget(payload);
  if (!target) return null;

  const key = `${id ?? 'anon'}:${target}`;
  if (alreadyHandled(key)) return null;

  navigate(target);
  return target;
}

type ExpoNotifications = typeof import('expo-notifications');
type OneSignalModule = typeof import('react-native-onesignal');

function loadExpoNotifications(): ExpoNotifications | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as ExpoNotifications;
  } catch {
    return null;
  }
}

/**
 * Dinleyicileri bağlar; dönen fonksiyon temizler (geliştirme sırasında
 * hızlı yeniden yüklemede mükerrer dinleyici kalmasın).
 */
export function attachNotificationRouter(): () => void {
  if (Platform.OS === 'web') return () => {};

  const cleanups: Array<() => void> = [];

  const notifications = loadExpoNotifications();
  if (notifications?.addNotificationResponseReceivedListener) {
    try {
      const subscription = notifications.addNotificationResponseReceivedListener((response) => {
        const request = response?.notification?.request;
        openNotificationPayload(request?.content?.data, request?.identifier);
      });
      cleanups.push(() => subscription?.remove?.());
    } catch {
      // Kısıtlı ortamlarda dinleyici yoksa sessiz geç.
    }

    // Uygulama kapalıyken gelen bildirime dokunulduysa açılışta bir kez işle.
    try {
      void notifications
        .getLastNotificationResponseAsync?.()
        ?.then((response) => {
          if (!response) return;
          const request = response.notification?.request;
          openNotificationPayload(request?.content?.data, request?.identifier);
          void notifications.clearLastNotificationResponseAsync?.();
        })
        .catch(() => undefined);
    } catch {
      // Eski sürümlerde bu API yok.
    }
  }

  const os = getOneSignal();
  if (os?.Notifications?.addEventListener) {
    try {
      const listener = (event: { notification?: { additionalData?: unknown; notificationId?: string } }) => {
        openNotificationPayload(event?.notification?.additionalData, event?.notification?.notificationId);
      };
      os.Notifications.addEventListener('click', listener as never);
      cleanups.push(() => {
        try {
          // OneSignal 5.x: removeEventListener('click', listener)
          (os.Notifications as unknown as { removeEventListener?: (name: string, cb: unknown) => void })
            .removeEventListener?.('click', listener);
        } catch {
          // Desteklenmiyorsa yok say.
        }
      });
    } catch {
      // Native modül yoksa (Expo Go) sessiz geç.
    }
  }

  return () => {
    for (const cleanup of cleanups) {
      try {
        cleanup();
      } catch {
        // Temizlik hatası akışı bozmasın.
      }
    }
  };
}

export type { OneSignalModule };
