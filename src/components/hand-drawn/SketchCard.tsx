import React, { memo, useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePress } from '@/design-system/motion';
import { pastelColor, useDesign, type PastelTone } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

import { SketchFrame } from './SketchFrame';

export type SketchCardProps = {
  children?: ReactNode;
  tone?: PastelTone;
  seed?: number;
  padding?: number;
  radius?: number;
  /** Kâğıt üstüne bant şeridi */
  tape?: boolean;
  /** Kartın hafif eğimi (derece) */
  rotate?: number;
  /** Sert kalem gölgesi */
  shadow?: boolean;
  hatch?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'none' | 'summary' | undefined;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

/**
 * Pastel boyalı, kenarları düzensiz kart. Basılabilir olduğunda ezilme
 * animasyonu UI thread'de çalışır ve alt gölge sabit kalır (kâğıttan kopma
 * hissi vermemesi için).
 */
function SketchCardImpl({
  children,
  tone = 'plain',
  seed = 7,
  padding = 16,
  radius = 18,
  tape = false,
  rotate = 0,
  shadow = true,
  hatch = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityRole,
  style,
  contentStyle,
}: SketchCardProps) {
  const design = useDesign();
  const { size, onLayout } = useMeasured();
  const fill = pastelColor(design, tone);
  const interactive = Boolean(onPress) && !disabled;
  const tilt = useMemo(() => (rotate === 0 ? 0 : rotate), [rotate]);
  const press = usePress(!interactive, tilt);

  const cardStyle = [styles.card];

  const body = (
    <Animated.View
      style={[
        styles.flex,
        !interactive ? style : null,
        interactive ? press.animatedStyle : tilt !== 0 ? { transform: [{ rotate: `${tilt}deg` }] } : null,
      ]}
    >
      <View onLayout={onLayout} style={cardStyle}>
        <SketchFrame
          width={size.width}
          height={size.height}
          seed={seed}
          radius={radius}
          fill={fill}
          shadow={shadow ? { dx: design.shadow.offset.x, dy: design.shadow.offset.y, opacity: design.shadow.opacity } : null}
          hatch={hatch}
          hatchColor={design.colors.ink}
          amp={design.wobble.card}
        />
        {tape ? (
          <View
            pointerEvents="none"
            style={[
              styles.tape,
              {
                backgroundColor: design.colors.tape,
                transform: [{ rotate: '-4deg' }],
              },
            ]}
          />
        ) : null}
        <View style={[styles.content, { padding }, contentStyle]}>{children}</View>
      </View>
    </Animated.View>
  );

  if (!interactive) return body;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      disabled={disabled}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={style}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { position: 'relative' },
  flex: { alignSelf: 'stretch' },
  content: { position: 'relative' },
  tape: {
    position: 'absolute',
    top: -9,
    left: 22,
    width: 54,
    height: 16,
    opacity: 0.85,
    borderRadius: 2,
  },
});

export const SketchCard = memo(SketchCardImpl);
