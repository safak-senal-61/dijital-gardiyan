import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';

import { loadSession } from './useSession';
import {
  afterAttempt,
  dueItems,
  emptyQueue,
  enqueue,
  itemKey,
  parseQueue,
  pendingCount,
  QUEUE_KEY,
  type QueueItem,
  type QueueState,
} from './queue';

/** Tek bir kuyruk kaydını sunucuya gönderir. */
async function send(item: QueueItem, token: string): Promise<void> {
  if (item.kind === 'daily') {
    const row = item.payload as { date: string; totalSeconds: number; goalSeconds: number };
    await api.syncUsage(token, [row]);
    return;
  }
  const row = item.payload as { date: string; apps: { id: string; name: string; seconds: number }[] };
  await api.syncAppUsage(token, [row]);
}

/**
 * Bekleyen kayıtları sırayla dener. Ağ yoksa erken çıkar; sunucunun kalıcı
 * olarak reddettiği kayıt (400) tekrar denenmez, atılır.
 */
export async function flushQueue(): Promise<{ sent: number; dropped: number; remaining: number }> {
  const session = await loadSession();
  if (session.status !== 'signed_in' || !session.accessToken) return { sent: 0, dropped: 0, remaining: 0 };

  let state = parseQueue(await AsyncStorage.getItem(QUEUE_KEY));
  let sent = 0;
  let dropped = 0;

  for (const item of dueItems(state, Date.now())) {
    try {
      await send(item, session.accessToken);
      const next = afterAttempt(state, item.key, true, Date.now());
      state = next.state;
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // Kalıcı doğrulama hatası: aynı gövdeyi tekrar denemek anlamsız.
      const permanent = /HTTP 4\d\d/.test(message) && !/HTTP 429/.test(message);
      const next = afterAttempt(state, item.key, false, Date.now());
      state = next.state;
      if (permanent || next.dropped) dropped += 1;
      if (!permanent) break; // ağ/sunucu sorunu: bu turda devam etme
    }
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(state));
  }

  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(state));
  return { sent, dropped, remaining: state.items.length };
}

async function push(items: QueueItem[]): Promise<void> {
  const current = parseQueue(await AsyncStorage.getItem(QUEUE_KEY));
  const next = enqueue(current, items, Date.now());
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
}

/** Bulut yedeği başarısız olduğunda günü kuyruğa alır. */
export async function queueDailyFailure(input: {
  date: string;
  totalSeconds: number;
  goalSeconds: number;
  apps?: { id: string; name: string; seconds: number }[];
}): Promise<void> {
  const items: QueueItem[] = [
    {
      key: itemKey('daily', input.date),
      kind: 'daily',
      payload: { date: input.date, totalSeconds: input.totalSeconds, goalSeconds: input.goalSeconds },
      attempts: 0,
      nextAttemptAt: 0,
    },
  ];
  if (input.apps && input.apps.length > 0) {
    items.push({
      key: itemKey('apps', input.date),
      kind: 'apps',
      payload: { date: input.date, apps: input.apps },
      attempts: 0,
      nextAttemptAt: 0,
    });
  }
  await push(items);
}

/** Birden çok günü tek işlemde kuyruğa alır (haftalık yedek başarısız olduğunda). */
export async function queueDays(
  days: readonly { date: string; totalSeconds: number; apps: { id: string; name: string; seconds: number }[] }[],
  goalSeconds: number,
): Promise<void> {
  const current = parseQueue(await AsyncStorage.getItem(QUEUE_KEY));
  const incoming: Omit<QueueItem, 'attempts' | 'nextAttemptAt'>[] = [];
  for (const day of days) {
    incoming.push({
      key: itemKey('daily', day.date),
      kind: 'daily',
      payload: { date: day.date, totalSeconds: day.totalSeconds, goalSeconds },
    });
    if (day.apps.length > 0) {
      incoming.push({ key: itemKey('apps', day.date), kind: 'apps', payload: { date: day.date, apps: day.apps } });
    }
  }
  const next = enqueue(current, incoming, Date.now());
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
}

export async function readQueue(): Promise<QueueState> {
  return parseQueue(await AsyncStorage.getItem(QUEUE_KEY));
}

export async function clearQueue(): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(emptyQueue()));
}

/**
 * Kuyruk durumunu izler: uygulama açıldığında ve kullanıcı elle yedekleme
 * çalıştırdığında bekleyen kayıtlar denenir.
 */
export function useSyncQueue(enabled = true) {
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const state = await readQueue();
    setPending(pendingCount(state, Date.now()));
  }, []);

  const flush = useCallback(async () => {
    setBusy(true);
    try {
      await flushQueue();
    } finally {
      setBusy(false);
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    void flush();
  }, [enabled, flush, refresh]);

  return { pending, busy, flush, refresh };
}
