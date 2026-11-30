import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { hatch, sketchCircle, wobblyRect } from '@/design-system/pencil';
import { haptic, springs } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';

export type SketchSwitchProps = {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  seed?: number;
};

const W = 54;
const H = 30;
const THUMB = 20;

/** Kalemle çizilmiş anahtar: yuva ve topuz ayrı ayrı titrer. */
function SketchSwitchImpl({ value, onChange, disabled = false, label, seed = 34 }: SketchSwitchProps) {
  const design = useDesign();
  const x = useSharedValue(value ? W - THUMB - 5 : 5);

  useEffect(() => {
    x.value = withSpring(value ? W - THUMB - 5 : 5, springs.pop);
  }, [value, x]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const track = wobblyRect({ w: W, h: H, r: H / 2, seed, amp: 1.1, density: 3, overshoot: 1 });
  const thumb = sketchCircle(THUMB / 2 + 0.5, THUMB / 2 + 0.5, THUMB / 2 - 1, seed + 5, 0.8, 0.98);
  const shade = hatch(W, H, seed + 9, 6, -44, 0.7).path;

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('light');
        onChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      hitSlop={10}
      style={[styles.wrap, { opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={{ width: W, height: H }}>
        <Svg width={W} height={H}>
          <Path
            d={track}
            fill={value ? design.colors.mint : design.colors.cardAlt}
            stroke={design.colors.ink}
            strokeWidth={design.stroke.base}
            strokeLinecap="round"
          />
          <Path d={shade} stroke={design.colors.ink} strokeWidth={0.7} opacity={0.12} fill="none" />
        </Svg>
        <Animated.View style={[styles.thumb, thumbStyle]}>
          <Svg width={THUMB} height={THUMB}>
            <Path
              d={thumb}
              fill={value ? design.colors.card : design.colors.card}
              stroke={design.colors.ink}
              strokeWidth={1.5}
            />
          </Svg>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: 44, justifyContent: 'center' },
  thumb: { position: 'absolute', top: (H - THUMB) / 2, left: 0 },
});

export const SketchSwitch = memo(SketchSwitchImpl);
