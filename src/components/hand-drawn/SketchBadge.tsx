import React, { memo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { pastelColor, useDesign, type PastelTone } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

import { SketchFrame } from './SketchFrame';
import { SketchIcon, type SketchIconName } from './SketchIcon';

export type SketchBadgeProps = {
  label: string;
  tone?: PastelTone;
  icon?: SketchIconName;
  /** Küçük renk noktası (canlı durum) */
  dot?: boolean;
  dotColor?: string;
  seed?: number;
  style?: StyleProp<ViewStyle>;
};

/** Kâğıt üstüne yapıştırılmış küçük etiket. */
function SketchBadgeImpl({ label, tone = 'butter', icon, dot = false, dotColor, seed = 61, style }: SketchBadgeProps) {
  const design = useDesign();
  const { size, onLayout } = useMeasured();

  return (
    <View onLayout={onLayout} style={[styles.badge, style]}>
      <SketchFrame
        width={size.width}
        height={size.height}
        seed={seed}
        radius={11}
        fill={pastelColor(design, tone)}
        strokeWidth={design.stroke.thin}
        amp={1.1}
        doublePass={false}
      />
      <View style={styles.row}>
        {dot ? (
          <View style={[styles.dot, { backgroundColor: dotColor ?? design.colors.success }]} />
        ) : icon ? (
          <SketchIcon name={icon} size={13} color={design.colors.ink} strokeWidth={2} />
        ) : null}
        <Text style={[design.type.label, { color: design.colors.ink, fontSize: 10.5 }]}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', minHeight: 26, justifyContent: 'center', paddingHorizontal: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});

export const SketchBadge = memo(SketchBadgeImpl);
