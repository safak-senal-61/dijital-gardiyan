import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  addReelsCountListener,
  addReelsStateListener,
  getReelsDashboard,
  isReelsNativeAvailable,
  type ReelsDashboard,
} from './reelsModule';

type State = {
  data: ReelsDashboard | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
};

/**
 * Reels paneli verisi. Sayaç olayı geldiğinde tam paneli yeniden sorgulamak
 * yerine yalnızca bugünkü sayı güncellenir; haftalık/aylık sorgular yalnızca
 * ekran açılışında, uygulama öne gelince veya elle yenilemede çalışır.
 */
export function useReelsDashboard() {
  const [state, setState] = useState<State>({
    data: null,
    loading: isReelsNativeAvailable,
    refreshing: false,
    error: null,
  });
  const alive = useRef(true);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    if (!isReelsNativeAvailable) {
      setState({ data: null, loading: false, refreshing: false, error: null });
      return;
    }
    setState((prev) => ({
      ...prev,
      loading: mode === 'initial' && !prev.data,
      refreshing: mode === 'refresh',
      error: null,
    }));
    try {
      const data = await getReelsDashboard();
      if (!alive.current) return;
      setState({ data, loading: false, refreshing: false, error: null });
    } catch (error) {
      if (!alive.current) return;
      setState((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        error: error instanceof Error ? error.message : 'unknown',
      }));
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load('initial');
    return () => {
      alive.current = false;
    };
  }, [load]);

  useEffect(() => {
    const countSub = addReelsCountListener((event) => {
      setState((prev) => {
        if (!prev.data) return prev;
        const total = Math.max(prev.data.today.totalReels, event.totalToday);
        const limit = prev.data.decision.limit;
        const remaining = limit > 0 ? Math.max(0, limit - total) : 0;
        const percent = limit > 0 ? Math.min(999, Math.round((total / limit) * 100)) : 0;
        return {
          ...prev,
          data: {
            ...prev.data,
            today: { ...prev.data.today, totalReels: total },
            decision: {
              ...prev.data.decision,
              consumed: total,
              remaining,
              percent,
              reached: limit > 0 && total >= limit,
            },
          },
        };
      });
    });
    const stateSub = addReelsStateListener((event) => {
      setState((prev) => {
        if (!prev.data) return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            diagnostics: {
              ...prev.data.diagnostics,
              available: true,
              inReels: event.inReels,
              screenConfidence: event.confidence,
              lastObservationAtMs: event.timestampMs,
            },
          },
        };
      });
    });
    return () => {
      countSub.remove();
      stateSub.remove();
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load('refresh');
    });
    return () => sub.remove();
  }, [load]);

  const refresh = useCallback(() => load('refresh'), [load]);

  return { ...state, refresh };
}
