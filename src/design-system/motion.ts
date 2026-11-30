import * as Haptics from 'expo-haptics';
import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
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
 * Basma efekti: hafif ezilme + bir tık aşağı. Tümü UI thread'de.
 */
export function usePress(disabled = false, rotateDeg = 0) {
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);

  const onPressIn = useCallback(() => {
    if (disabled) return;
    scale.value = withSpring(0.965, springs.press);
    lift.value = withSpring(1.6, springs.press);
    haptic('light');
  }, [disabled, lift, scale]);

  const onPressOut = useCallback(() => {
    if (disabled) return;
    scale.value = withSpring(1, springs.press);
    lift.value = withSpring(0, springs.press);
  }, [disabled, lift, scale]);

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

  useEffect(() => {
    if (!enabled) {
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
  }, [amplitude, enabled, period, rotate]);

  return useAnimatedStyle(() => ({ transform: [{ rotate: `${rotate.value}deg` }] }));
}

/**
 * Çizilerek gelme animasyonu (SVG stroke-dashoffset).
 * `length` yolun gerçek uzunluğu; bilinmiyorsa geniş bir tahmin verilir.
 */
export function useDrawIn(length: number, delayMs = 0, active = true) {
  const progress = useSharedValue(active ? 0 : 1);

  useEffect(() => {
    if (!active) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delayMs,
      withTiming(1, { duration: durations.draw, easing: Easing.out(Easing.cubic) }),
    );
    return () => cancelAnimation(progress);
  }, [active, delayMs, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.value),
  }));

  return { animatedProps, progress, AnimatedPath };
}

/** Başarı anı: kısa büyüme + yerine oturma. */
export function usePop(trigger: boolean) {
  const value = useSharedValue(0);

  useEffect(() => {
    if (!trigger) return;
    value.value = withSequence(withTiming(1.14, { duration: 130 }), withSpring(1, springs.pop));
    return () => cancelAnimation(value);
  }, [trigger, value]);

  return useAnimatedStyle(() => ({ transform: [{ scale: value.value || 1 }] }));
}

/** Modal / sheet giriş animasyonu. */
export function useEnter(visible: boolean, from: 'center' | 'bottom' = 'center') {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = visible
      ? withSpring(1, springs.pop)
      : withTiming(0, { duration: durations.fast });
    return () => cancelAnimation(progress);
  }, [progress, visible]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform:
      from === 'center'
        ? [{ scale: 0.92 + progress.value * 0.08 }, { rotate: `${(1 - progress.value) * -2}deg` }]
        : [{ translateY: (1 - progress.value) * 260 }],
  }));
}

export { withTiming, withSpring, withDelay, withSequence, withRepeat, Easing };
