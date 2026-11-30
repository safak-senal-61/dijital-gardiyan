import React, { type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { SketchBackground, SketchCard } from '@/components/hand-drawn';
import { squiggle } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  grid?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Alt sekme çubuğu varsa ekstra boşluk */
  tabBarSpace?: boolean;
};

/** Her ekranın zemini: kâğıt + güvenli alan + kaydırma kabı. */
export function Screen({ children, scroll = true, grid = false, contentStyle, tabBarSpace = false }: ScreenProps) {
  const insets = useSafeAreaInsets();

  if (!scroll) {
    return (
      <SketchBackground grid={grid} style={styles.fill}>
        <View style={[styles.fill, { paddingTop: insets.top }, contentStyle]}>{children}</View>
      </SketchBackground>
    );
  }

  return (
    <SketchBackground grid={grid} style={styles.fill}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          {
            paddingTop: insets.top + 6,
            paddingBottom: insets.bottom + (tabBarSpace ? 118 : 40),
            paddingHorizontal: 18,
          },
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SketchBackground>
  );
}

type SectionTitleProps = {
  children: string;
  action?: ReactNode;
  /** Başlığın altına kalem çizgisi */
  underline?: boolean;
};

/** Bölüm başlığı: el yazısı + dalgalı alt çizgi. */
export function SectionTitle({ children, action, underline = true }: SectionTitleProps) {
  const design = useDesign();
  return (
    <View style={styles.sectionWrap}>
      <View style={styles.sectionRow}>
        <View style={{ flexShrink: 1 }}>
          <Text style={[design.type.title, { color: design.colors.ink, fontSize: 27 }]} numberOfLines={1}>
            {children}
          </Text>
          {underline ? (
            <Svg width={Math.min(180, children.length * 11)} height={7} style={{ marginTop: -2 }}>
              <Path
                d={squiggle(Math.min(180, children.length * 11), children.length * 7, 1.8)}
                stroke={design.colors.accent}
                strokeWidth={2}
                fill="none"
                strokeLinecap="round"
                opacity={0.75}
                transform="translate(0 4)"
              />
            </Svg>
          ) : null}
        </View>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </View>
  );
}

/** Küçük istatistik kutusu (ana sayfa ve rapor ekranları). */
export function StatTile({
  label,
  value,
  tone = 'plain',
  icon,
  rotate = 0,
}: {
  label: string;
  value: string;
  tone?: 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'peach' | 'plain';
  icon?: ReactNode;
  rotate?: number;
}) {
  const design = useDesign();
  return (
    <SketchCard
      tone={tone}
      padding={10}
      radius={14}
      seed={seedFromString(tone + label)}
      rotate={rotate}
      style={{ flex: 1 }}
    >
      <View style={styles.statHead}>
        {icon}
        <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 9, flex: 1 }]} numberOfLines={2}>
          {label}
        </Text>
      </View>
      <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20, marginTop: 3 }]} numberOfLines={1}>
        {value}
      </Text>
    </SketchCard>
  );
}

function seedFromString(value: string): number {
  let sum = 0;
  for (let i = 0; i < value.length; i += 1) sum += value.charCodeAt(i);
  return sum;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sectionWrap: { marginTop: 22, marginBottom: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  action: { paddingBottom: 2 },
  statWrap: { flex: 1, flexDirection: 'row' },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
