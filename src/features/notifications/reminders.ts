import { Platform } from 'react-native';

/**
 * Günlük hatırlatma bildirimleri.
 *
 * Yalnızca cihazda zamanlanan yerel bildirimler kullanılır; sunucuya bildirim
 * anahtarı ya da cihaz kimliği gönderilmez. İzin verilmezse hiçbir şey
 * zamanlanmaz ve arayüz bunu açıkça söyler — "açık" görünüp çalışmayan bir
 * anahtar bırakılmaz.
 */

import { REMINDER_ID, formatReminderTime } from './reminderTime';

export {
  REMINDER_ID,
  formatReminderTime,
  parseReminderTime,
  type ReminderTime,
} from './reminderTime';

export type ReminderResult =
  | { status: 'scheduled'; time: string }
  | { status: 'denied' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

type NotificationsModule = typeof import('expo-notifications');

async function loadModule(): Promise<NotificationsModule | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

export async function cancelReminder(): Promise<void> {
  const module = await loadModule();
  if (!module) return;
  try {
    await module.cancelScheduledNotificationAsync(REMINDER_ID);
  } catch {
    // Zaten yoksa sessiz geç: iptal işlemi hataya düşmez.
  }
}

/**
 * Her gün belirtilen saatte tek bir hatırlatma zamanlar; önceki kayıt silinir
 * (aynı kimlikle tekrar zamanlamak mükerrer bildirim üretmez).
 */
export async function scheduleDailyReminder(
  hour: number,
  minute: number,
  messages: { title: string; body: string },
): Promise<ReminderResult> {
  const module = await loadModule();
  if (!module) return { status: 'unsupported' };

  const current = await module.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain) {
    const asked = await module.requestPermissionsAsync();
    granted = asked.granted;
  }
  if (!granted) return { status: 'denied' };

  try {
    if (Platform.OS === 'android') {
      await module.setNotificationChannelAsync('reminders', {
        name: 'Hatırlatmalar',
        importance: module.AndroidImportance?.DEFAULT ?? 3,
      });
    }
    await module.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
    await module.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: { title: messages.title, body: messages.body, sound: false },
      trigger: {
        type: module.SchedulableTriggerInputTypes?.DAILY ?? ('daily' as never),
        hour,
        minute,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      } as never,
    });
    return { status: 'scheduled', time: formatReminderTime(hour, minute) };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

/** Uygulama açıkken gelen bildirimi göster (varsayılan olarak gösterilmez). */
export async function enableForegroundDisplay(): Promise<void> {
  const module = await loadModule();
  if (!module) return;
  try {
    module.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowAlert: true,
      }),
    });
  } catch {
    // Eski sürümlerde alan adları farklı; sessizce geç.
  }
}
