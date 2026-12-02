import { Linking, Platform } from 'react-native';

import type { Language } from '@/store/useSettingsStore';

import { reviveCopy, weeklyCopy, type NotificationPersona } from './copy';
import { REMINDER_ID } from './reminderTime';
import { NOTIFICATION_TARGETS, reviveSlots, weeklyTarget } from './targets';

/**
 * Bildirim planı.
 *
 * Cihaz üzerinde zamanlanan bildirimler kullanılır: uygulama kapalıyken de
 * çalışır, sunucu anahtarı gerektirmez ve kullanım verisi dışarı çıkmaz.
 * (Sunucudan gönderilen OneSignal push'ları ayrı yoldan çalışmaya devam eder;
 * bu plan onların yerini almaz, tamamlar.)
 *
 * Kişiye göre iki plan var:
 *  - member: haftanın her günü farklı bir hatırlatma + hedef/seri odaklı geri çağırma
 *  - guest : hesap açmaya davet eden daha yumuşak metinler
 */

type NotificationsModule = typeof import('expo-notifications');

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export type PlanOptions = {
  persona: NotificationPersona;
  language: Language;
  hour: number;
  minute: number;
  /** Günlük hatırlatmalar (haftanın 7 günü, farklı metinler). */
  daily: boolean;
  /** Uzun süre girilmeyince geri çağıran bildirimler. */
  revive: boolean;
  /** Geri çağırmalar daha sık mı (1–7. günler + 10/14/21/30, bazı günler çift). */
  frequentRevive?: boolean;
};

export type PlanResult =
  | { status: 'scheduled'; count: number }
  | { status: 'denied' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

const PLAN_PREFIX = 'dg-plan:';
const CHANNEL_ID = 'reminders';

async function loadModule(): Promise<NotificationsModule | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

/** İzin durumunu üç anlamlı hâle indirger: verildi / sorulabilir / engellendi. */
export async function getPermissionState(): Promise<PermissionState> {
  const module = await loadModule();
  if (!module) return 'unsupported';
  try {
    const current = await module.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (current.status === 'undetermined' || current.canAskAgain) return 'undetermined';
    return 'denied';
  } catch {
    return 'denied';
  }
}

export async function requestPermission(): Promise<PermissionState> {
  const module = await loadModule();
  if (!module) return 'unsupported';
  try {
    const current = await module.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (!current.canAskAgain) return 'denied';
    const asked = await module.requestPermissionsAsync();
    if (asked.granted) return 'granted';
    return asked.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}

/** İzin engellendiyse tek çözüm sistem ayarları: kullanıcıyı oraya götürür. */
export async function openSystemNotificationSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Bazı önizleme ortamlarında ayar ekranı yok; sessiz geç.
  }
}

async function ensureChannel(module: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await module.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Hatırlatmalar',
      importance: module.AndroidImportance?.DEFAULT ?? 3,
      sound: null,
    });
  } catch {
    // Kanal zaten varsa veya desteklenmiyorsa sorun değil.
  }
}

async function cancelOwn(module: NotificationsModule): Promise<void> {
  try {
    const all = await module.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((item) => {
          const id = item.identifier ?? '';
          return id.startsWith(PLAN_PREFIX) || id === REMINDER_ID;
        })
        .map((item) => module.cancelScheduledNotificationAsync(item.identifier).catch(() => undefined)),
    );
  } catch {
    // Liste alınamazsa tekil iptaller yine denenir.
    await module.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
  }
}

/** Bu uygulamanın zamanladığı tüm bildirimleri siler. */
export async function cancelNotificationPlan(): Promise<void> {
  const module = await loadModule();
  if (!module) return;
  await cancelOwn(module);
}

/**
 * Planı baştan kurar: önce kendi bildirimlerini siler, sonra kişiye ve dile
 * göre yeniden zamanlar. Böylece tekrar çağrılması mükerrer bildirim üretmez.
 */
export async function syncNotificationPlan(options: PlanOptions): Promise<PlanResult> {
  const module = await loadModule();
  if (!module) return { status: 'unsupported' };

  if (!options.daily && !options.revive) {
    await cancelOwn(module);
    return { status: 'scheduled', count: 0 };
  }

  // Burada izin istenmez: plan sessizce kurulur. İzin istemek yalnızca
  // kullanıcı bir anahtara dokunduğunda (bildirimler ekranı) olur.
  const permission = await getPermissionState();
  if (permission !== 'granted') {
    return { status: permission === 'unsupported' ? 'unsupported' : 'denied' };
  }

  try {
    await ensureChannel(module);
    await cancelOwn(module);

    const { hour, minute } = options;
    const week = weeklyCopy(options.persona, options.language);
    let count = 0;

    if (options.daily) {
      for (let weekday = 1; weekday <= 7; weekday += 1) {
        // 1 = Pazar. Diziyi pazartesiden başlattığımız için kaydırıyoruz.
        const index = (weekday + 5) % 7;
        const copy = week[index] ?? week[0]!;
        await module.scheduleNotificationAsync({
          identifier: `${PLAN_PREFIX}daily-${weekday}`,
          content: {
            title: copy.title,
            body: copy.body,
            sound: false,
            // Dokununca günün konusuna uygun ekran açılır.
            data: {
              route: NOTIFICATION_TARGETS[weeklyTarget(index)],
              kind: 'daily',
              day: String(weekday),
            },
          },
          trigger: {
            type: module.SchedulableTriggerInputTypes.WEEKLY,
            weekday,
            hour,
            minute,
            channelId: CHANNEL_ID,
          } as never,
        });
        count += 1;
      }
    }

    if (options.revive) {
      const copy = reviveCopy(options.persona, options.language);
      const slots = reviveSlots(hour, minute, options.frequentRevive !== false);
      for (const slot of slots) {
        const date = new Date();
        date.setDate(date.getDate() + slot.offsetDays);
        date.setHours(slot.hour, slot.minute, 0, 0);
        if (date.getTime() <= Date.now()) continue;
        const message = copy[slot.copyIndex % copy.length] ?? copy[0]!;
        // Misafiri ileride doğrudan hesap açmaya davet et; üyeyi ana ekrana götür.
        const target =
          options.persona === 'guest' && slot.offsetDays >= 7 ? 'signin' : 'home';
        await module.scheduleNotificationAsync({
          identifier: `${PLAN_PREFIX}revive-${slot.offsetDays}${slot.second ? '-b' : ''}`,
          content: {
            title: message.title,
            body: message.body,
            sound: false,
            data: {
              route: NOTIFICATION_TARGETS[target],
              kind: 'revive',
              day: String(slot.offsetDays),
            },
          },
          trigger: {
            type: module.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: CHANNEL_ID,
          } as never,
        });
        count += 1;
      }
    }

    return { status: 'scheduled', count };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}
