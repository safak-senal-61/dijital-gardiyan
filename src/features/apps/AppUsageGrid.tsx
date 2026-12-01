import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/hand-drawn/AppIcon';
import { useBreakpoint } from '@/design-system/layout';
import { useDesign } from '@/design-system/theme';
import { formatDurationShort, type Locale } from '@/lib/format';

import type { AppUsageEntry } from '@/features/usage/types';

import { preferDisplayName } from './catalog';
import { useAppLogos } from './useAppLogos';

/**
 * Uygulama ızgarası: her hücrede uygulamanın görsel kimliği, adı, bugünkü
 * süresi ve toplam içindeki payı. Sıralama gerçek ölçümden gelir; veri yoksa
 * bileşen hiçbir şey uydurmaz, çağıran taraf boş durumu gösterir.
 */

export type AppUsageGridProps = {
  apps: readonly AppUsageEntry[];
  /** Gösterilecek en fazla uygulama sayısı. */
  limit?: number;
  /** Sütun sayısı; dar ekranlarda 4 iyi duruyor. */
  columns?: 3 | 4 | 5 | 6;
  locale?: Locale;
  /** Baş harf/ marka simgesi boyutu. */
  iconSize?: number;
  /** Simgesi olmayanlar için katalogdan ad + logo çekilsin mi (demo modda false). */
  allowLookup?: boolean;
};

export function AppUsageGrid({
  apps,
  limit = 8,
  columns,
  locale = 'tr',
  iconSize = 54,
  allowLookup = false,
}: AppUsageGridProps) {
  const design = useDesign();
  const { gridColumns } = useBreakpoint();
  // Çağıran sütun vermezse ekran genişliğine göre seçilir.
  const columnCount = columns ?? gridColumns;
  const { t } = useTranslation();
  const logos = useAppLogos(apps, allowLookup);

  const top = [...apps].sort((a, b) => b.durationSeconds - a.durationSeconds).slice(0, limit);
  if (top.length === 0) return null;

  const total = top.reduce((sum, app) => sum + app.durationSeconds, 0);
  const max = top[0]?.durationSeconds ?? 1;
  const cellWidth = `${100 / columnCount}%` as const;

  return (
    <View style={styles.grid}>
      {top.map((app) => {
        const share = total > 0 ? Math.round((app.durationSeconds / total) * 100) : 0;
        const fill = Math.max(0.06, app.durationSeconds / max);
        const logo = logos[app.appIdentifier];
        const displayName = preferDisplayName(app.appIdentifier, app.displayName, logo?.displayName);
        const iconUri = app.iconUri ?? logo?.iconUri;
        return (
          <View
            key={app.appIdentifier || app.displayName}
            style={[styles.cell, { width: cellWidth }]}
            accessible
            accessibilityRole="text"
            accessibilityLabel={t('apps.gridItem', {
              name: displayName,
              time: formatDurationShort(app.durationSeconds, locale),
              share,
            })}
          >
            <AppIcon
              appIdentifier={app.appIdentifier}
              displayName={displayName}
              iconUri={iconUri}
              size={iconSize}
            />
            <Text numberOfLines={1} style={[design.type.caption, styles.name, { color: design.colors.ink }]}>
              {displayName}
            </Text>
            <Text style={[design.type.label, styles.time, { color: design.colors.inkSoft }]}>
              {formatDurationShort(app.durationSeconds, locale)}
            </Text>
            <View style={[styles.track, { backgroundColor: design.colors.inkFaint }]}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.round(fill * 100)}%`,
                    backgroundColor: app.category === 'social' ? design.colors.danger : design.colors.accent,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 4 },
  cell: { alignItems: 'center', paddingHorizontal: 2 },
  name: { marginTop: 6, fontSize: 11.5, lineHeight: 15, textAlign: 'center' },
  time: { fontSize: 10.5, lineHeight: 13, marginTop: 1, letterSpacing: 0.2 },
  track: { height: 3, borderRadius: 2, width: '62%', marginTop: 5, overflow: 'hidden' },
  fill: { height: 3, borderRadius: 2 },
});
