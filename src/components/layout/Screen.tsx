import React, { type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { SketchBackground, SketchCard } from '@/components/hand-drawn';
import { Reveal } from '@/components/layout/Reveal';
import { squiggle } from '@/design-system/pencil';
import { breakpointFor } from '@/design-system/breakpoints';
import { pastelColor, useDesign } from '@/design-system/theme';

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
  const { width } = useWindowDimensions();
  // Geniş ekranda içerik ortalanır ve okunabilir genişlikte kalır.
  const { contentMaxWidth } = breakpointFor(width);
  const columnStyle: ViewStyle = { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' };

  if (!scroll) {
    return (
      <SketchBackground grid={grid} style={styles.fill}>
        <View style={[styles.fill, { paddingTop: insets.top }, contentStyle]}>
          <View style={[styles.fill, columnStyle]}>{children}</View>
        </View>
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
            paddingBottom: insets.bottom + (tabBarSpace ? 140 : 40),
            paddingHorizontal: 18,
          },
          contentStyle,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Reveal style={columnStyle}>{children}</Reveal>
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
          <Text style={[design.type.title, { color: design.colors.ink, fontSize: 27, lineHeight: 34 }]} numberOfLines={1}>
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
        <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 10.5, flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </Text>
      </View>
      <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20, marginTop: 3 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </SketchCard>
  );
}

/** Dar ekranlarda üç kutu yan yana sığmadığı için dikey istatistik listesi. */
export function StatList({
  items,
}: {
  items: readonly { label: string; value: string; tone?: 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'peach' | 'plain'; icon?: ReactNode }[];
}) {
  const design = useDesign();
  return (
    <SketchCard tone="plain" padding={6} seed={seedFromString(items.map((i) => i.label).join(''))} style={{ marginTop: 12 }}>
      {items.map((item, index) => (
        <View key={item.label}>
          <View style={styles.statLine}>
            <View style={styles.statMark}>
              {item.icon ?? <View style={[styles.statDot, { backgroundColor: pastelColor(design, item.tone ?? 'mint') }]} />}
            </View>
            <Text style={[design.type.caption, { color: design.colors.inkSoft, flex: 1, paddingRight: 8 }]} numberOfLines={2}>
              {item.label}
            </Text>
            <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]} numberOfLines={1}>
              {item.value}
            </Text>
          </View>
          {index < items.length - 1 ? <View style={[styles.statRule, { backgroundColor: design.colors.inkSoft }]} /> : null}
        </View>
      ))}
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
  statLine: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 8 },
  statMark: { width: 16, alignItems: 'center' },
  statDot: { width: 9, height: 9, borderRadius: 4.5 },
  statRule: { height: 1, opacity: 0.12, marginHorizontal: 10 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
