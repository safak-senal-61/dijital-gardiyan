import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useSettingsStore } from '@/store/useSettingsStore';

import { currentStreak, totalSeconds, weeklyAverage } from './analytics';
import { getPermissionStatus, getTodayUsage, getWeeklyUsage, isNativeUsageAvailable, requestUsagePermission } from './usageModule';
import type { DayUsage, UsagePermissionStatus } from './types';

export type UsageStatus = 'loading' | 'ready' | 'empty' | 'permission-required' | 'unavailable';

type State = {
  status: UsageStatus;
  permission: UsagePermissionStatus;
  today: DayUsage | null;
  week: DayUsage[];
};

const initial: State = {
  status: 'loading',
  permission: 'denied',
  today: null,
  week: [],
};

// Ekranlar arasında paylaşılan kısa ömürlü önbellek: ana sayfa, raporlar ve
// kilit kartı aynı anda bağlandığında yerel modüle birden fazla aynı sorgu
// gitmez. Önbellek yalnızca görüntüleme içindir; izin veya ayar değişiminde
// `reload()` taze veri ister.
const CACHE_TTL_MS = 20_000;
let cache: { at: number; state: State } | null = null;
let inflight: Promise<State> | null = null;

async function fetchUsageState(): Promise<State> {
  if (!isNativeUsageAvailable) {
    return { status: 'unavailable', permission: 'unavailable', today: null, week: [] };
  }

  const permission = await getPermissionStatus();
  if (permission !== 'granted') {
    return { status: 'permission-required', permission, today: null, week: [] };
  }

  const [today, week] = await Promise.all([getTodayUsage(), getWeeklyUsage()]);
  const resolvedWeek = week ?? (today ? [today] : []);
  return {
    status: today && totalSeconds(today) > 0 ? 'ready' : 'empty',
    permission,
    today,
    week: resolvedWeek,
  };
}

export function useUsage() {
  const goalSeconds = useSettingsStore((s) => s.dailyGoalSeconds);
  const [state, setState] = useState<State>(() => cache?.state ?? initial);

  const load = useCallback(async (force = false) => {
    if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) {
      setState(cache.state);
      return;
    }
    if (inflight) {
      setState(await inflight);
      return;
    }

    setState((prev) => (prev.status === 'ready' ? prev : { ...prev, status: 'loading' }));
    inflight = fetchUsageState();
    try {
      const next = await inflight;
      cache = { at: Date.now(), state: next };
      setState(next);
    } catch {
      // Sessizce eski veriyi koru; ekranda yanlış sıfır göstermekten iyidir.
      setState((prev) => (prev.status === 'loading' ? { ...prev, status: 'empty' } : prev));
    } finally {
      inflight = null;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Ayarlardan döndüğünde (izin verildiyse) veriyi otomatik yenile. Aynı anda
  // birden çok ekran bağlıysa istek tekilleştirilir.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load(true);
    });
    return () => sub.remove();
  }, [load]);

  const requestPermission = useCallback(async () => {
    const granted = await requestUsagePermission();
    if (granted) await load(true);
    else setState((prev) => ({ ...prev, status: 'permission-required', permission: 'denied' }));
  }, [load]);

  const derived = useMemo(() => {
    const used = totalSeconds(state.today);
    const yesterday = state.week.length >= 2 ? totalSeconds(state.week[state.week.length - 2] ?? null) : 0;
    return {
      usedSeconds: used,
      goalSeconds,
      remainingSeconds: Math.max(0, goalSeconds - used),
      overGoal: used > goalSeconds,
      streak: currentStreak(state.week, goalSeconds),
      weekAverage: weeklyAverage(state.week),
      yesterdaySeconds: yesterday,
      compliance: goalSeconds > 0 ? Math.min(1, used / goalSeconds) : 0,
      timeEarned: Math.max(0, goalSeconds - used),
    };
  }, [state.today, state.week, goalSeconds]);

  const reload = useCallback(() => load(true), [load]);

  return { ...state, ...derived, reload, requestPermission };
}
