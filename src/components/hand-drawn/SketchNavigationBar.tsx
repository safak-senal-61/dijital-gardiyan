import React, { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { wobblyLine } from '@/design-system/pencil';
import { haptic } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';

import { SketchIcon } from './SketchIcon';

export type SketchNavigationBarProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  /** Altına kalem çizgisi çekilsin mi */
  divider?: boolean;
};

/** Üst çubuk: geri oku ve başlık elle çizilmiş gibi durur. */
function SketchNavigationBarImpl({ title, subtitle, onBack, right, divider = true }: SketchNavigationBarProps) {
  const design = useDesign();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
      <View style={styles.row}>
        {onBack ? (
          <Pressable
            onPress={() => {
              haptic('light');
              onBack();
            }}
            accessibilityRole="button"
            accessibilityLabel="Geri"
            hitSlop={12}
            style={styles.back}
          >
            <SketchIcon name="arrowLeft" size={24} color={design.colors.ink} strokeWidth={1.9} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}

        <View style={styles.titleWrap}>
          <Text numberOfLines={1} style={[design.type.title, { color: design.colors.ink }]}>
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={[design.type.caption, { color: design.colors.inkSoft }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.right}>{right}</View>
      </View>

      {divider ? (
        <Svg width="100%" height={3} style={styles.divider}>
          <Path
            d={wobblyLine(8, 1.5, 340, 1.2, 91, 0.9, 9)}
            stroke={design.colors.inkFaint}
            strokeWidth={1.2}
            fill="none"
            strokeLinecap="round"
          />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  titleWrap: { flex: 1 },
  right: { minWidth: 40, alignItems: 'flex-end' },
  divider: { marginTop: 6, marginLeft: -8 },
});

export const SketchNavigationBar = memo(SketchNavigationBarImpl);
