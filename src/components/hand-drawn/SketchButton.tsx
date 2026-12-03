import React, { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePress } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

import { SketchFrame } from './SketchFrame';
import { SketchIcon, type SketchIconName } from './SketchIcon';

export type SketchButtonVariant = 'primary' | 'paper' | 'outline' | 'ghost' | 'danger';
export type SketchButtonSize = 'sm' | 'md' | 'lg';

export type SketchButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: SketchButtonVariant;
  size?: SketchButtonSize;
  icon?: SketchIconName;
  iconRight?: SketchIconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  seed?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

// Dokunma hedefi 48 pt'nin altına inmez; küçük boy eskiden 44'tü ve
// parmakla ıskalanıyordu.
const heights: Record<SketchButtonSize, number> = { sm: 52, md: 60, lg: 72 };
const fonts: Record<SketchButtonSize, number> = { sm: 18, md: 20, lg: 23 };

/**
 * El çizimi buton. Basıldığında kalemin kâğıda bastırması gibi hafifçe
 * ezilir; gölge sabit kaldığı için buton "kalkmaz", sadece içine gömülür.
 */
function SketchButtonImpl({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  disabled = false,
  loading = false,
  fullWidth = false,
  seed = 13,
  style,
  accessibilityHint,
}: SketchButtonProps) {
  const design = useDesign();
  const { size: box, onLayout } = useMeasured();
  const press = usePress(disabled || loading, 0);

  const isDisabled = disabled || loading;

  const look = (() => {
    switch (variant) {
      case 'primary':
        return { fill: design.colors.accent, ink: design.colors.card, text: design.colors.card };
      case 'paper':
        return { fill: design.colors.butter, ink: design.colors.ink, text: design.colors.ink };
      case 'outline':
        return { fill: null, ink: design.colors.ink, text: design.colors.ink };
      case 'ghost':
        return { fill: null, ink: 'transparent', text: design.colors.accent };
      case 'danger':
        return { fill: design.colors.blush, ink: design.colors.danger, text: design.colors.danger };
    }
  })();

  const textColor = isDisabled ? design.colors.inkSoft : look.text;
  const fontSize = fonts[size];

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={8}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={fullWidth ? styles.full : undefined}
    >
      <Animated.View style={[press.animatedStyle, fullWidth ? styles.full : styles.auto]}>
        <View
          onLayout={onLayout}
          style={[
            styles.base,
            { minHeight: heights[size], opacity: isDisabled ? 0.55 : 1 },
            fullWidth ? styles.full : styles.auto,
            style,
          ]}
        >
          <SketchFrame
            width={box.width}
            height={box.height}
            seed={seed}
            radius={size === 'lg' ? 20 : 16}
            fill={look.fill}
            ink={look.ink === 'transparent' ? undefined : look.ink}
            strokeWidth={variant === 'outline' ? design.stroke.bold : design.stroke.base}
            amp={design.wobble.button}
            shadow={variant !== 'ghost' ? { dx: 2, dy: 3, opacity: 0.13 } : null}
          />
          <View style={styles.row} pointerEvents="none">
            {loading ? (
              <ActivityIndicator size="small" color={textColor} />
            ) : icon ? (
              <SketchIcon name={icon} size={size === 'lg' ? 24 : 21} color={textColor} strokeWidth={1.8} />
            ) : null}
            <Text
              numberOfLines={2}
              style={[
                design.type.bodyStrong,
                { color: textColor, fontSize, letterSpacing: 0.3, textAlign: 'center' },
              ]}
            >
              {label}
            </Text>
            {iconRight ? <SketchIcon name={iconRight} size={19} color={textColor} strokeWidth={1.8} /> : null}
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 10,
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  full: { width: '100%', alignSelf: 'stretch' },
  auto: { alignSelf: 'flex-start' },
});

export const SketchButton = memo(SketchButtonImpl);
