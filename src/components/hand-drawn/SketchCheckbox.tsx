import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { checkPath, wobblyRect } from '@/design-system/pencil';
import { haptic, springs } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';

export type SketchCheckboxProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  seed?: number;
};

const BOX = 26;

/** Kutunun içindeki onay işareti çizilerek gelir. */
function SketchCheckboxImpl({ checked, onChange, label, description, disabled = false, seed = 41 }: SketchCheckboxProps) {
  const design = useDesign();
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(checked ? 1 : 0, springs.pop);
  }, [checked, progress]);

  const checkStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.6 + progress.value * 0.4 }, { rotate: `${(1 - progress.value) * -8}deg` }],
  }));

  const border = wobblyRect({ w: BOX, h: BOX, r: 6, seed, amp: 0.9, density: 3, overshoot: 1.5 });
  const check = checkPath(BOX, seed + 2);

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('light');
        onChange(!checked);
      }}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={[styles.row, { opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={styles.box}>
        <Svg width={BOX} height={BOX}>
          <Path
            d={border}
            fill={checked ? design.colors.mint : 'transparent'}
            stroke={checked ? design.colors.ink : design.colors.inkSoft}
            strokeWidth={design.stroke.base}
            strokeLinecap="round"
          />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, checkStyle]}>
          <Svg width={BOX} height={BOX}>
            <Path
              d={check}
              stroke={design.colors.ink}
              strokeWidth={2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </View>

      {label ? (
        <View style={styles.texts}>
          <Text style={[design.type.body, { color: design.colors.ink }]}>{label}</Text>
          {description ? (
            <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 1 }]}>{description}</Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 44 },
  box: { width: BOX, height: BOX, marginTop: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, paddingTop: 1 },
});

export const SketchCheckbox = memo(SketchCheckboxImpl);
