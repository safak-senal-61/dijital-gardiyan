import { useCallback, useEffect, useMemo, useState } from 'react';

import { useSettingsStore } from '@/store/useSettingsStore';

import { currentStreak, totalSeconds, weeklyAverage } from './analytics';
import { getDemoToday, getDemoWeek } from './demo';
import { getPermissionStatus, getTodayUsage, getWeeklyUsage, isNativeUsageAvailable, requestUsagePermission } from './usageModule';
import type { DayUsage, UsagePermissionStatus } from './types';

export type UsageStatus = 'loading' | 'ready' | 'empty' | 'permission-required' | 'unavailable';

type State = {
  status: UsageStatus;
  permission: UsagePermissionStatus;
  today: DayUsage | null;
  week: DayUsage[];
  isDemo: boolean;
};

const initial: State = {
  status: 'loading',
  permission: 'denied',
  today: null,
  week: [],
  isDemo: false,
};

export function useUsage() {
  const demoMode = useSettingsStore((s) => s.demoMode);
  const goalSeconds = useSettingsStore((s) => s.dailyGoalSeconds);
  const [state, setState] = useState<State>(initial);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading' }));

    if (demoMode) {
      const week = getDemoWeek();
      const today = week[week.length - 1] ?? getDemoToday();
      setState({ status: 'ready', permission: 'granted', today, week, isDemo: true });
      return;
    }

    if (!isNativeUsageAvailable) {
      setState({ status: 'unavailable', permission: 'unavailable', today: null, week: [], isDemo: false });
      return;
    }

    const permission = await getPermissionStatus();
    if (permission !== 'granted') {
      setState({ status: 'permission-required', permission, today: null, week: [], isDemo: false });
      return;
    }

    const [today, week] = await Promise.all([getTodayUsage(), getWeeklyUsage()]);
    const resolvedWeek = week ?? (today ? [today] : []);
    setState({
      status: today && totalSeconds(today) > 0 ? 'ready' : 'empty',
      permission,
      today,
      week: resolvedWeek,
      isDemo: false,
    });
  }, [demoMode]);

  useEffect(() => {
    void load();
  }, [load]);

  const requestPermission = useCallback(async () => {
    const granted = await requestUsagePermission();
    if (granted) await load();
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

  return { ...state, ...derived, reload: load, requestPermission };
}
