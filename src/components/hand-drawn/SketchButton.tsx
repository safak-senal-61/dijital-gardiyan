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

// Dokunma hedefi 48 pt'nin altına inmez. Yazı boyutları büyütülünce yatay
// dolgu azaltıldı; aksi halde "30 dk" gibi kısa etiketler bile taşıyor ve
// butonlar bozuk görünüyordu.
const heights: Record<SketchButtonSize, number> = { sm: 48, md: 56, lg: 64 };
const fonts: Record<SketchButtonSize, number> = { sm: 15, md: 17, lg: 20 };
const pads: Record<SketchButtonSize, number> = { sm: 14, md: 20, lg: 24 };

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
            { minHeight: heights[size], paddingHorizontal: pads[size], opacity: isDisabled ? 0.55 : 1 },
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
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              allowFontScaling={false}
              style={[
                design.type.bodyStrong,
                { color: textColor, fontSize, letterSpacing: 0.3, textAlign: 'center', flexShrink: 1 },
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
    paddingVertical: 8,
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
