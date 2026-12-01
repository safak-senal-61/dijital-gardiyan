import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSettingsStore } from '@/store/useSettingsStore';

import type { DayUsage } from '@/features/usage/types';

import { syncAppUsage, syncDailyUsage } from './usageSync';

type Phase = 'idle' | 'busy' | 'done' | 'empty' | 'signed_out' | 'not_configured' | 'error' | 'demo';

/**
 * Kullanıcının başlattığı bulut yedeği. Demo modunda hiçbir şey gönderilmez;
 * yalnızca gerçek cihaz ölçümleri yüklenir.
 */
export function useUsageSync(days: readonly DayUsage[]) {
  const { t } = useTranslation();
  const goalSeconds = useSettingsStore((s) => s.dailyGoalSeconds);
  const demoMode = useSettingsStore((s) => s.demoMode);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(0);
  const [appCount, setAppCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (demoMode) {
      setPhase('demo');
      return;
    }
    setPhase('busy');
    setError(null);
    const result = await syncDailyUsage(days, goalSeconds);
    if (result.status === 'synced') {
      // Günlük toplamlar yazıldıktan sonra uygulama bazlı süreler de gönderilir.
      const appsResult = await syncAppUsage(days);
      setAppCount(appsResult.status === 'synced' ? appsResult.count : 0);
      setCount(result.count);
      setPhase('done');
      return;
    }
    if (result.status === 'error') setError(result.message);
    setPhase(result.status);
  }, [days, demoMode, goalSeconds]);

  const message = (() => {
    switch (phase) {
      case 'busy':
        return t('common.loading');
      case 'done':
        return appCount > 0 ? t('profile.cloudDoneApps', { count, apps: appCount }) : t('profile.cloudDone', { count });
      case 'empty':
        return t('profile.cloudEmpty');
      case 'signed_out':
        return t('profile.cloudSignedOut');
      case 'not_configured':
        return t('profile.cloudNotConfigured');
      case 'demo':
        return t('profile.cloudEmpty');
      case 'error':
        return `${t('profile.cloudError')}: ${error ?? ''}`.trim();
      default:
        return t('profile.cloudHint');
    }
  })();

  return { message, run, busy: phase === 'busy' };
}
