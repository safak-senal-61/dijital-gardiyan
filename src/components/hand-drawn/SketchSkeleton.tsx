import React, { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useMotionLevel } from '@/design-system/useMotion';
import { wobblyRect } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

export type SketchSkeletonProps = {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  seed?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * Yükleniyor iskeleti: kalemle hafifçe karalanmış boş kutu, nabız gibi
 * soluklaşır. Yüzde genişlik verilebilir.
 */
function SketchSkeletonImpl({ width = '100%', height = 16, radius = 6, seed = 97, style }: SketchSkeletonProps) {
  const design = useDesign();
  const pulse = useSharedValue(0.45);
  const level = useMotionLevel();

  React.useEffect(() => {
    if (level === 'off') {
      pulse.value = 0.8;
      return undefined;
    }
    pulse.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return undefined;
  }, [level, pulse]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const numericWidth = typeof width === 'number' ? width : 240;
  const rect = wobblyRect({ w: numericWidth, h: height, r: radius, seed, amp: 0.8, density: 3 });

  return (
    <Animated.View style={[{ width, height }, animated, style]}>
      <Svg width="100%" height={height} viewBox={`0 0 ${numericWidth} ${height}`} preserveAspectRatio="none">
        <Path d={rect} fill={design.colors.inkFaint} opacity={0.55} />
      </Svg>
    </Animated.View>
  );
}

/** Ayraç: kâğıda çekilmiş soluk kalem çizgisi. */
function SketchDividerImpl({ style }: { style?: StyleProp<ViewStyle> }) {
  const design = useDesign();
  return (
    <View style={[styles.divider, style]}>
      <Svg width="100%" height={6} viewBox="0 0 300 6" preserveAspectRatio="none">
        <Path
          d="M0 3 Q40 2.2 80 3.1 Q120 3.9 160 2.9 Q200 2.1 240 3.2 Q270 3.9 300 3"
          stroke={design.colors.inkFaint}
          strokeWidth={1.2}
          fill="none"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ divider: { width: '100%' } });

export const SketchSkeleton = memo(SketchSkeletonImpl);
export const SketchDivider = memo(SketchDividerImpl);
