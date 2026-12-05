import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchChart,
  SketchDivider,
  SketchProgressBar,
  SketchSkeleton,
} from '@/components/hand-drawn';
import { AppUsageRow, EmptyState } from '@/components/layout/Bits';
import { Screen, SectionTitle, StatTile } from '@/components/layout/Screen';
import { byCategory, hourlyBuckets, topApps, totalSeconds } from '@/features/usage/analytics';
import { getTodaySocialStats, type SocialStatsSnapshot } from '@/features/usage/usageModule';
import { useUsage } from '@/features/usage/useUsage';
import { formatDuration } from '@/lib/format';
import { useDesign } from '@/design-system/theme';

function formatSince(ms: number): string {
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec} sn önce`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} dk önce`;
  return `${Math.round(min / 60)} sa önce`;
}

export default function UsageScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const usage = useUsage();
  const [social, setSocial] = useState<SocialStatsSnapshot | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let alive = true;
    void getTodaySocialStats()
      .then((snap) => {
        if (alive && snap) setSocial(snap);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [usage.usedSeconds]);

  const apps = topApps(usage.today, 12);
  const maxSeconds = apps[0]?.durationSeconds ?? 1;
  const categories = useMemo(() => byCategory(usage.today), [usage.today]);
  const categoryTotal = categories.reduce((sum, c) => sum + c.seconds, 0) || 1;

  const hours = useMemo(() => {
    const buckets = hourlyBuckets(usage.today?.hourlySeconds ?? new Array<number>(24).fill(0));
    const labels = t('usage.hourBuckets', { returnObjects: true }) as unknown as string[];
    return buckets.map((seconds, index) => ({
      label: labels[index] ?? `${index}`,
      value: Math.round(seconds / 60),
      tone: (['lavender', 'mint', 'butter', 'sky', 'peach', 'blush'] as const)[index % 6]!,
    }));
  }, [t, usage.today]);

  const loading = usage.status === 'loading';
  const blocked = usage.status === 'permission-required' || usage.status === 'unavailable';

  return (
    <Screen tabBarSpace>
      <View style={styles.header}>
        <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40 }]}>{t('usage.title')}</Text>
      </View>
      <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -6, marginBottom: 10 }]}>
        {t('usage.dayTotal')}
      </Text>

      {Platform.OS === 'android' ? (
        <SketchCard tone="lavender" padding={14} seed={11} rotate={-0.2} style={{ marginBottom: 12 }}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>{t('reels.open')}</Text>
              <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>{t('reels.openBody')}</Text>
            </View>
            <SketchBadge label="Reels" tone="butter" icon="flame" />
          </View>
          <SketchButton
            label={t('reels.openCta')}
            size="sm"
            onPress={() => router.push('/reels')}
            style={{ marginTop: 10 }}
          />
        </SketchCard>
      ) : null}

      {blocked ? (
        <EmptyState
          art="onboarding-lock"
          title={t('usage.permissionTitle')}
          body={t('usage.permissionBody')}
          action={
            <SketchButton
              label={t('usage.permissionCta')}
              icon="lock"
              size="sm"
              onPress={() => router.push('/permissions')}
              style={{ marginTop: 8 }}
            />
          }
        />
      ) : (
        <>
          <SketchCard tone="lavender" seed={19} padding={16} rotate={0.5} hatch>
            <View style={styles.rowBetween}>
              <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('common.today')}</Text>
              <SketchBadge label={`${usage.streak} ${t('home.streak')}`} tone="butter" icon="flame" />
            </View>
            {loading ? (
              <SketchSkeleton width={140} height={40} />
            ) : (
              <Text style={[design.type.numberHero, { color: design.colors.ink }]}>
                {formatDuration(usage.usedSeconds, locale)}
              </Text>
            )}
            <SketchProgressBar
              value={usage.compliance}
              overLimit={usage.overGoal}
              tone="mint"
              label={t('home.goal')}
              valueLabel={formatDuration(usage.goalSeconds, locale)}
              seed={31}
            />
          </SketchCard>

          <View style={styles.statRow}>
            <StatTile label={t('home.weekAvg')} value={formatDuration(usage.weekAverage, locale)} tone="mint" rotate={-0.4} />
            <StatTile label={t('home.remaining')} value={formatDuration(usage.remainingSeconds, locale)} tone="butter" rotate={0.3} />
            <StatTile label={t('home.timeEarned')} value={formatDuration(usage.timeEarned, locale)} tone="sky" rotate={-0.2} />
          </View>

          <SectionTitle>{t('usage.hours')}</SectionTitle>
          <SketchCard tone="plain" seed={47} padding={14}>
            {loading ? (
              <SketchSkeleton height={130} radius={10} />
            ) : (
              <SketchChart variant="bars" data={hours} height={118} formatValue={(v) => `${v} dk`} />
            )}
          </SketchCard>

          <SectionTitle>{t('usage.byCategory')}</SectionTitle>
          <SketchCard tone="plain" seed={53} padding={16}>
            {categories.length > 0 ? (
              <SketchChart
                variant="donut"
                data={categories.slice(0, 5).map((c, i) => ({
                  label: t(`usage.cat.${c.category}`, { defaultValue: c.category }),
                  value: c.seconds,
                  tone: (['lavender', 'mint', 'butter', 'blush', 'sky'] as const)[i % 5]!,
                }))}
                size={150}
                centerValue={formatDuration(totalSeconds(usage.today), locale)}
                centerLabel={t('common.today')}
              />
            ) : (
              <Text style={[design.type.body, { color: design.colors.inkSoft }]}>{t('usage.empty')}</Text>
            )}
          </SketchCard>

          <SectionTitle>{t('usage.byApp')}</SectionTitle>
          {apps.length > 0 ? (
            <SketchCard tone="plain" seed={59} padding={14}>
              {apps.map((app, index) => (
                <View key={app.appIdentifier}>
                  <AppUsageRow
                    appIdentifier={app.appIdentifier}
                    iconUri={app.iconUri}
                    name={app.displayName}
                    seconds={app.durationSeconds}
                    maxSeconds={maxSeconds}
                    label={formatDuration(app.durationSeconds, locale)}
                    tone={(['mint', 'lavender', 'butter', 'sky', 'peach', 'blush'] as const)[index % 6]!}
                  />
                  {index < apps.length - 1 ? <SketchDivider style={{ marginVertical: 2 }} /> : null}
                </View>
              ))}
              <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
                {`${Math.round(categoryTotal / 60)} dk · ${apps.length} uygulama`}
              </Text>
            </SketchCard>
          ) : (
            <EmptyState art="state-chart" title={t('usage.empty')} body={t('usage.emptyBody')} />
          )}

          {Platform.OS === 'android' && social && (social.totalScrolls > 0 || social.totalTransitions > 0) ? (
            <>
              <SectionTitle>Sosyal Medya Etkileşimi</SectionTitle>
              <SketchCard tone="butter" seed={73} padding={14}>
                <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 17 }]}>
                  {`~${social.totalScrolls} kaydırma/video · ${social.totalTransitions} geçiş`}
                </Text>
                {social.lastScrollAtMs ? (
                  <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
                    {`Son algılanan geçiş: ${formatSince(social.lastScrollAtMs)}`}
                  </Text>
                ) : (
                  <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
                    Henüz geçiş sayılmadı. Instagram/TikTok açıkken Reels veya hikâye kaydırınca sayaç artar.
                  </Text>
                )}
                <View style={{ marginTop: 8, gap: 4 }}>
                  {social.byApp.map((item) => (
                    <Text key={item.packageName} style={[design.type.caption, { color: design.colors.inkSoft }]}>
                      • {item.displayName}: ~{item.scrolls} kaydırma · {item.transitions} geçiş
                    </Text>
                  ))}
                </View>
              </SketchCard>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
});
