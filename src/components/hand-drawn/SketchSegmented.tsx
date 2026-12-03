import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { haptic, settle } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';
import { useMotionLevel } from '@/design-system/useMotion';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

type Props<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  label?: string;
};

/**
 * Tam genişlikte üçlü seçici. Küçük yan yana düğmeler yerine satırı eşit
 * paylaşır; dokunma alanı 46 pt'nin altına inmez, yazı taşmaz.
 */
export function SketchSegmented<T extends string>({ options, value, onChange, label }: Props<T>) {
  const design = useDesign();
  const level = useMotionLevel();
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const shift = useSharedValue(0);

  React.useEffect(() => {
    if (level === 'off') {
      shift.value = index;
      return;
    }
    shift.value = withSpring(index, { damping: 18, stiffness: 220, mass: 0.8 });
  }, [index, level, shift]);

  const marker = useAnimatedStyle(() => ({
    transform: [{ translateX: `${shift.value * 100}%` }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.track,
        { backgroundColor: design.colors.cardAlt, borderColor: design.colors.ink },
      ]}
    >
      {level !== 'off' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.marker,
            marker,
            { width: `${100 / options.length}%`, backgroundColor: design.colors.mint },
          ]}
        />
      ) : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => {
              if (option.value === value) return;
              onChange(option.value);
              haptic('light');
            }}
            style={({ pressed }) => [
              styles.cell,
              active && level === 'off' ? { backgroundColor: design.colors.mint } : null,
              pressed ? { opacity: 0.8 } : null,
            ]}
          >
            <Text
              numberOfLines={1}
              allowFontScaling={false}
              style={[
                design.type.bodyStrong,
                { fontSize: 14.5, color: design.colors.ink, textAlign: 'center' },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1.6,
    overflow: 'hidden',
    padding: 3,
    position: 'relative',
  },
  marker: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 11,
    opacity: 0.9,
  },
  cell: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 11,
  },
});
