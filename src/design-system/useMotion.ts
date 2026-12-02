import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useSettingsStore, type MotionLevel } from '@/store/useSettingsStore';

/**
 * Tek yerden yönetilen hareket politikası.
 *
 * Üç kaynağı birleştirir:
 *  1. Kullanıcının Ayarlar > Hareket seçimi (tam / hafif / kapalı)
 *  2. İşletim sisteminin "hareketi azalt" tercihi
 *  3. Web'de hareket azaltma medya sorgusu
 *
 * Bileşenler animasyon kurmadan önce bunu sorar; 'off' iken hiç animasyon
 * kurulmaz, bu yüzden düşük donanımlı cihazlarda görülen titreme/kırpışma
 * ortadan kalkar.
 */

export type { MotionLevel };

/** Animasyon yoğunluğu: mesafe ve süre çarpanları. */
export const motionSpec = {
  full: { distance: 14, duration: 420, stagger: 55, floaty: true },
  soft: { distance: 6, duration: 240, stagger: 0, floaty: false },
  off: { distance: 0, duration: 0, stagger: 0, floaty: false },
} as const;

export function systemReducesMotion(): boolean {
  if (Platform.OS !== 'web') return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** React dışından (ör. açılış katmanı) okumak için. */
export function currentMotionLevel(): MotionLevel {
  return useSettingsStore.getState().motion;
}

export function useMotionLevel(): MotionLevel {
  const level = useSettingsStore((s) => s.motion);
  const [systemReduce, setSystemReduce] = useState<boolean>(systemReducesMotion);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setSystemReduce(value);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value: boolean) => {
      if (alive) setSystemReduce(value);
    });
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  if (level === 'off') return 'off';
  if (systemReduce) return level === 'full' ? 'soft' : 'off';
  return level;
}

export function useMotionSpec() {
  const level = useMotionLevel();
  return { level, ...motionSpec[level] };
}
