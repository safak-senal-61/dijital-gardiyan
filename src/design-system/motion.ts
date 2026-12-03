import * as Haptics from 'expo-haptics';
import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Path } from 'react-native-svg';

import { currentMotionLevel, useMotionLevel } from './useMotion';
import { useSettingsStore } from '@/store/useSettingsStore';
import { durations } from './tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Yaylar: kalem darbesi gibi hafif abartılı, ama sönümlü. */
export const springs = {
  press: { damping: 18, stiffness: 420, mass: 0.5 },
  float: { damping: 14, stiffness: 90, mass: 0.9 },
  pop: { damping: 11, stiffness: 260, mass: 0.7 },
} as const;

export function haptic(kind: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  // Ayarlar > Titreşim kapalıysa hiçbir dokunsal geri bildirim gönderilmez.
  if (!useSettingsStore.getState().haptics) return;
  try {
    if (kind === 'success') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      void Haptics.impactAsync(
        kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
      );
    }
  } catch {
    // Donanım yoksa sessizce geç: geri bildirim kritik değil.
  }
}

/**
 * Değeri yayla hedefe taşır; hareket "kapalı" ise animasyon kurmadan doğrudan
 * hedefe oturtur. Böylece hareket kapalıyken hiçbir bileşen titremez.
 */
export function settle(
  value: SharedValue<number>,
  target: number,
  config: 'press' | 'float' | 'pop' = 'press',
) {
  if (currentMotionLevel() === 'off') {
    cancelAnimation(value);
    value.value = target;
    return;
  }
  value.value = withSpring(target, springs[config]);
}

/**
 * Basma efekti: hafif ezilme + bir tık aşağı. Tümü UI thread'de.
 */
export function usePress(disabled = false, rotateDeg = 0) {
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  // Hareket kapalıysa basma animasyonu hiç kurulmaz; yalnızca dokunsal geri
  // bildirim kalır. (Önceden bu ayar yalnızca giriş animasyonlarını etkiliyordu.)
  const level = useMotionLevel();
  const still = disabled || level === 'off';

  const onPressIn = useCallback(() => {
    if (still) {
      if (!disabled) haptic('light');
      return;
    }
    scale.value = withSpring(0.965, springs.press);
    lift.value = withSpring(1.6, springs.press);
    haptic('light');
  }, [disabled, lift, scale, still]);

  const onPressOut = useCallback(() => {
    if (still) return;
    scale.value = withSpring(1, springs.press);
    lift.value = withSpring(0, springs.press);
  }, [lift, scale, still]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: lift.value },
      { scale: scale.value },
      ...(rotateDeg === 0 ? [] : [{ rotate: `${rotateDeg}deg` }]),
    ],
  }));

  return { onPressIn, onPressOut, animatedStyle, scale };
}

/**
 * Kartın kâğıt üstünde duruyormuş gibi çok hafif nefes alması.
 * `enabled=false` iken hiç animasyon kurulmaz (pil dostu).
 */
export function useFloat(enabled = true, amplitude = 0.35, period = 5200) {
  const rotate = useSharedValue(0);
  const level = useMotionLevel();
  const on = enabled && level !== 'off';

  useEffect(() => {
    if (!on) {
      cancelAnimation(rotate);
      rotate.value = 0;
      return;
    }
    rotate.value = withRepeat(
      withSequence(
        withTiming(amplitude, { duration: period / 2, easing: Easing.inOut(Easing.quad) }),
        withTiming(-amplitude, { duration: period / 2, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
    return () => cancelAnimation(rotate);
  }, [amplitude, on, period, rotate]);

  return useAnimatedStyle(() => ({ transform: [{ rotate: `${rotate.value}deg` }] }));
}

/**
 * Çizilerek gelme animasyonu (SVG stroke-dashoffset).
 * `length` yolun gerçek uzunluğu; bilinmiyorsa geniş bir tahmin verilir.
 */
export function useDrawIn(length: number, delayMs = 0, active = true) {
  const progress = useSharedValue(active ? 0 : 1);
  const level = useMotionLevel();

  useEffect(() => {
    if (!active || level === 'off') {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delayMs,
      withTiming(1, { duration: durations.draw, easing: Easing.out(Easing.cubic) }),
    );
    return () => cancelAnimation(progress);
  }, [active, delayMs, level, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.value),
  }));

  return { animatedProps, progress, AnimatedPath };
}

/** Başarı anı: kısa büyüme + yerine oturma. */
export function usePop(trigger: boolean) {
  const value = useSharedValue(0);
  const level = useMotionLevel();

  useEffect(() => {
    if (!trigger) return;
    if (level === 'off') {
      value.value = 1;
      return;
    }
    value.value = withSequence(withTiming(1.14, { duration: 130 }), withSpring(1, springs.pop));
    return () => cancelAnimation(value);
  }, [level, trigger, value]);

  return useAnimatedStyle(() => ({ transform: [{ scale: value.value || 1 }] }));
}

/** Modal / sheet giriş animasyonu. */
export function useEnter(visible: boolean, from: 'center' | 'bottom' = 'center') {
  const progress = useSharedValue(visible ? 1 : 0);
  const level = useMotionLevel();

  useEffect(() => {
    if (level === 'off') {
      progress.value = visible ? 1 : 0;
      return;
    }
    progress.value = visible
      ? withSpring(1, springs.pop)
      : withTiming(0, { duration: durations.fast });
    return () => cancelAnimation(progress);
  }, [level, progress, visible]);

  return useAnimatedStyle(() => ({
    opacity: level === 'off' ? 1 : progress.value,
    transform:
      from === 'center'
        ? [{ scale: 0.92 + progress.value * 0.08 }, { rotate: `${(1 - progress.value) * -2}deg` }]
        : [{ translateY: (1 - progress.value) * 260 }],
  }));
}

export { withTiming, withSpring, withDelay, withSequence, withRepeat, Easing };
