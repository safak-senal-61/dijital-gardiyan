import React, { useEffect, type ReactNode } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useMotionLevel } from '@/design-system/useMotion';

type Props = {
  children: ReactNode;
  /** Sıra: her öğe 60 ms arayla gelir. */
  index?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Yumuşak giriş: öğe aşağıdan yukarı süzülerek belirir. Hareket "kapalı"
 * seçiliyse animasyon hiç kurulmaz, içerik doğrudan yerinde durur.
 */
export function Appear({ children, index = 0, distance = 18, style }: Props) {
  const level = useMotionLevel();
  const progress = useSharedValue(level === 'off' ? 1 : 0);

  useEffect(() => {
    if (level === 'off') {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      Math.min(index, 8) * 55,
      withTiming(1, {
        duration: level === 'soft' ? 200 : 460,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [index, level, progress]);

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * distance }],
  }));

  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
