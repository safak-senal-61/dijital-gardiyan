import React, { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { springs } from '@/design-system/motion';
import { sketchCircle } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type SketchRingProps = {
  /** 0–1 */
  progress: number;
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  seed?: number;
};

/** Kalemle çizilmiş halka; ilerleme yayı yumuşakça dolar. */
function SketchRingImpl({
  progress,
  size = 120,
  thickness = 12,
  color,
  trackColor,
  children,
  seed = 29,
}: SketchRingProps) {
  const design = useDesign();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const radius = (size - thickness) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  const value = useSharedValue(clamped);
  useEffect(() => {
    value.value = withSpring(clamped, springs.float);
  }, [clamped, value]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - Math.max(0, Math.min(1, value.value))),
  }));

  const track = sketchCircle(center, center, radius, seed, 1.4, 0.995, 0.008);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Path
          d={track}
          stroke={trackColor ?? design.colors.inkFaint}
          strokeWidth={thickness}
          fill="none"
          opacity={0.8}
          strokeLinecap="round"
        />
        {/* İlerleme yayı gerçek daire üzerinde çizilir; çevre uzunluğu tam bilindiği için yay eksik/kesik görünmez. */}
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke={color ?? design.colors.accent}
          strokeWidth={thickness - 1}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          rotation={-90}
          originX={center}
          originY={center}
          animatedProps={animatedProps}
        />
      </Svg>
      {children ? <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });

export const SketchRing = memo(SketchRingImpl);
