import React, { type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown } from 'react-native-reanimated';

import { useMotionSpec } from '@/design-system/useMotion';

type Props = {
  children: ReactNode;
  /** Sıralı girişte gecikme (ms). */
  delay?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * Giriş animasyonu yalnızca ilk açılışta mı oynasın? Sekme değişimlerinde
   * her seferinde tekrar etmesin diye çağıran taraf karar verir.
   */
  once?: boolean;
};

/**
 * İçeriğin yumuşak girişi: hafif yukarı kayma + sönümden gelme.
 * Hareket kapalıysa düz bir View olarak render edilir (sıfır maliyet).
 */
export function Reveal({ children, delay = 0, style }: Props) {
  const motion = useMotionSpec();

  if (motion.level === 'off') {
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  if (motion.level === 'soft') {
    return (
      <Animated.View entering={FadeIn.delay(delay).duration(220)} style={style}>
        {children}
      </Animated.View>
    );
  }

  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(motion.duration).easing(Easing.out(Easing.cubic))}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
