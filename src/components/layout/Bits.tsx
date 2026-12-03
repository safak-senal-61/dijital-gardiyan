import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { AiArtName } from '@/assets/illustrations/ai';
import { AiArt, Illustration, SketchBadge, SketchCard, SketchIcon, SketchProgressBar, type IllustrationName, type SketchIconName } from '@/components/hand-drawn';
import { AppIcon } from '@/components/hand-drawn/AppIcon';
import { sketchCircle } from '@/design-system/pencil';
import { useDesign } from '@/design-system/theme';

/** Yuvarlak, kalemle çizilmiş ikon düğmesi. */
export function IconButton({
  name,
  onPress,
  label,
  badge = false,
  tone = 'plain',
}: {
  name: SketchIconName;
  onPress: () => void;
  label: string;
  badge?: boolean;
  tone?: 'plain' | 'butter' | 'lavender' | 'mint';
}) {
  const design = useDesign();
  const fill = tone === 'plain' ? design.colors.card : design.colors[tone];
  const size = 44;
  const circle = sketchCircle(size / 2, size / 2, size / 2 - 2, 47, 0.9, 0.99);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Path d={circle} fill={fill} stroke={design.colors.ink} strokeWidth={1.5} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <SketchIcon name={name} size={20} color={design.colors.ink} strokeWidth={1.8} />
      </View>
      {badge ? <View style={[styles.badge, { backgroundColor: design.colors.danger }]} /> : null}
    </Pressable>
  );
}

/** Liste satırı: ikon + başlık + sağ değer. */
export function ListRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  right,
  tone = 'plain',
}: {
  icon?: SketchIconName;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  tone?: 'plain' | 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'peach';
}) {
  const design = useDesign();
  const content = (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.iconWell, { backgroundColor: design.colors[tone === 'plain' ? 'cardAlt' : tone] }]}>
          <SketchIcon name={icon} size={18} color={design.colors.ink} strokeWidth={1.7} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[design.type.body, { color: design.colors.ink }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[design.type.number, { color: design.colors.inkSoft, fontSize: 16 }]}>{value}</Text>
      ) : null}
      {right}
      {onPress ? <SketchIcon name="chevronRight" size={16} color={design.colors.inkFaint} /> : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={styles.pressable}>
      {content}
    </Pressable>
  );
}

/** Uygulama kullanım satırı: ad + süre + ince ilerleme. */
export function AppUsageRow({
  name,
  seconds,
  maxSeconds,
  label,
  icon = 'apps',
  tone = 'mint',
  appIdentifier,
  iconUri,
}: {
  appIdentifier?: string;
  iconUri?: string | null;
  name: string;
  seconds: number;
  maxSeconds: number;
  label: string;
  icon?: SketchIconName;
  tone?: 'mint' | 'lavender' | 'butter' | 'blush' | 'sky' | 'peach';
}) {
  const design = useDesign();
  return (
    <View style={styles.appRow}>
      <View style={styles.appHead}>
        {appIdentifier ? (
          <AppIcon appIdentifier={appIdentifier} displayName={name} iconUri={iconUri ?? undefined} size={34} />
        ) : (
          <View style={[styles.iconWell, { backgroundColor: design.colors[tone] }]}>
            <SketchIcon name={icon} size={17} color={design.colors.ink} strokeWidth={1.6} />
          </View>
        )}
        <Text style={[design.type.body, { color: design.colors.ink, flex: 1 }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[design.type.number, { color: design.colors.ink, fontSize: 16 }]}>{label}</Text>
      </View>
      <SketchProgressBar value={maxSeconds > 0 ? seconds / maxSeconds : 0} height={9} tone={tone} seed={name.length * 11} />
    </View>
  );
}

/** Boş durum: karalanmış ikon + açıklama + eylem. */
export function EmptyState({
  icon = 'sparkle',
  art,
  aiArt,
  title,
  body,
  action,
}: {
  icon?: SketchIconName;
  /** Varsa ikon yerine elle çizilmiş sahne gösterilir. */
  art?: IllustrationName;
  /** Yapay zekâ ile üretilmiş büyük sahne; verilirse `art` yerine geçer. */
  aiArt?: AiArtName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const design = useDesign();
  return (
    <SketchCard tone="plain" padding={20} seed={101} hatch>
      <View style={styles.emptyInner}>
        {aiArt ? (
          <AiArt name={aiArt} size={172} style={{ marginBottom: -6 }} />
        ) : art ? (
          <Illustration name={art} size={148} style={{ marginBottom: -4 }} />
        ) : (
          <View style={[styles.emptyIcon, { backgroundColor: design.colors.butter }]}>
            <SketchIcon name={icon} size={34} color={design.colors.ink} strokeWidth={1.5} />
          </View>
        )}
        <Text style={[design.type.heading, { color: design.colors.ink, textAlign: 'center', fontSize: 19 }]}>
          {title}
        </Text>
        {body ? (
          <Text style={[design.type.body, { color: design.colors.inkSoft, textAlign: 'center', fontSize: 15 }]}>
            {body}
          </Text>
        ) : null}
        {action}
      </View>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 },
  pressable: { minHeight: 46 },
  iconWell: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  appRow: { gap: 4, paddingVertical: 7 },
  appHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  emptyInner: { alignItems: 'center', gap: 8 },
  emptyIcon: { width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
});

/** Bölüm başlığı yanındaki metin bağlantısı — dokunma alanı 44pt. */
export function LinkAction({ label, onPress }: { label: string; onPress: () => void }) {
  const design = useDesign();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 6 }}
    >
      <Text style={[design.type.body, { color: design.colors.accent, fontSize: 15 }]}>{label}</Text>
    </Pressable>
  );
}
