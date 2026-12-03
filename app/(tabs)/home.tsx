import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Appear,
  Illustration,
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchChart,
  SketchIcon,
  SketchProgressBar,
  SketchRing,
  SketchSkeleton,
  type SketchIconName,
} from '@/components/hand-drawn';
import { EmptyState, IconButton, LinkAction } from '@/components/layout/Bits';
import { AppUsageGrid } from '@/features/apps/AppUsageGrid';
import { GuestBanner } from '@/features/auth/GuestBanner';
import { Screen, SectionTitle, StatTile } from '@/components/layout/Screen';
import { totalSeconds, topApps } from '@/features/usage/analytics';
import { useUsage } from '@/features/usage/useUsage';
import { formatDuration, formatDurationShort } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

const dayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default function HomeScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const goalSeconds = useSettingsStore((s) => s.dailyGoalSeconds);
  const logoLookup = useSettingsStore((s) => s.logoLookup);
  const usage = useUsage();

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return t('home.morning');
    if (hour < 18) return t('home.afternoon');
    return t('home.evening');
  }, [t]);

  const weekData = useMemo(
    () =>
      usage.week.map((day, index) => ({
        label: t(`common.weekdaysShort.${dayKeys[index] ?? 'mon'}`),
        value: Math.round(totalSeconds(day) / 60),
        tone: index === usage.week.length - 1 ? ('lavender' as const) : ('mint' as const),
      })),
    [t, usage.week],
  );

  const apps = topApps(usage.today, 8);
  const loading = usage.status === 'loading';
  const noData = usage.status === 'empty' || usage.status === 'permission-required' || usage.status === 'unavailable';

  return (
    <Screen tabBarSpace grid>
      {/* Üst satır: kelime markası + bildirim */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{greeting}</Text>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40, lineHeight: 42 }]}>
            Dijital Gardiyan
          </Text>
          <Text style={[design.type.note, { color: design.colors.inkSoft, marginTop: -2 }]}>
            {t('common.slogan')}
          </Text>
        </View>
        <IconButton
          name="bell"
          label={t('profile.notifications')}
          onPress={() => router.push('/notifications')}
          tone="butter"
        />
      </View>

      <GuestBanner />

      <Appear index={0}>
      {/* Bugünün özeti */}
      <SketchCard tone="butter" seed={17} padding={16} rotate={-0.6} tape style={{ marginTop: 18 }} hatch>
        <View style={styles.cardHead}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('home.todayTitle')}</Text>
        </View>

        {loading ? (
          <View style={{ gap: 10, marginTop: 10 }}>
            <SketchSkeleton width={150} height={38} />
            <SketchSkeleton width={190} height={14} />
          </View>
        ) : (
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={[design.type.numberHero, { color: design.colors.ink }]}>
                {formatDuration(usage.usedSeconds, locale)}
              </Text>
              <View style={styles.metaRow}>
                <SketchIcon name="target" size={14} color={design.colors.inkSoft} strokeWidth={1.7} />
                <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 14.5 }]}>
                  {`${t('home.goal')} ${formatDuration(goalSeconds, locale)}`}
                </Text>
              </View>
              <View style={styles.metaRow}>
                <SketchIcon
                  name={usage.overGoal ? 'flame' : 'clock'}
                  size={14}
                  color={usage.overGoal ? design.colors.danger : design.colors.success}
                  strokeWidth={1.7}
                />
                <Text
                  style={[
                    design.type.body,
                    { color: usage.overGoal ? design.colors.danger : design.colors.success, fontSize: 14.5 },
                  ]}
                >
                  {usage.overGoal
                    ? `${t('home.over')} · ${formatDuration(usage.usedSeconds - goalSeconds, locale)}`
                    : `${t('home.remaining')} ${formatDuration(usage.remainingSeconds, locale)}`}
                </Text>
              </View>
            </View>

            <SketchRing progress={usage.compliance} size={104} thickness={12} seed={23}>
              <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 24 }]}>
                {`${Math.round(usage.compliance * 100)}%`}
              </Text>
              <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 8 }]}>HEDEF</Text>
            </SketchRing>
          </View>
        )}

        <SketchProgressBar
          value={usage.compliance}
          overLimit={usage.overGoal}
          tone="mint"
          height={12}
          seed={64}
          label={t('home.timeEarned')}
          valueLabel={formatDuration(usage.timeEarned, locale)}
        />
      </SketchCard>
      </Appear>

      <Appear index={1}>
      {/* Üç küçük istatistik */}
      <View style={styles.statRow}>
        <StatTile
          label={t('home.vsYesterday')}
          value={`${usage.usedSeconds >= usage.yesterdaySeconds ? '+' : '−'}${formatDuration(
            Math.abs(usage.usedSeconds - usage.yesterdaySeconds),
            locale,
          )}`}
          tone="sky"
          rotate={-0.5}
        />
        <StatTile label={t('home.weekAvg')} value={formatDuration(usage.weekAverage, locale)} tone="mint" rotate={0.4} />
        <StatTile label={t('home.streak')} value={`${usage.streak} gün`} tone="lavender" rotate={-0.3} />
      </View>
      </Appear>

      <SectionTitle>{t('home.quickActions')}</SectionTitle>
      <Appear index={2}>
      <View style={styles.quickGrid}>
        <QuickAction
          icon="target"
          label={t('home.startFocus')}
          tone="lavender"
          rotate={-0.7}
          onPress={() => router.push('/focus')}
        />
        <QuickAction
          icon="lock"
          label={t('home.createLimit')}
          tone="blush"
          rotate={0.6}
          onPress={() => router.push('/limits')}
        />
        <QuickAction
          icon="clock"
          label={t('home.editGoal')}
          tone="mint"
          rotate={0.5}
          onPress={() => router.push('/goal-editor')}
        />
        <QuickAction
          icon="chart"
          label={t('home.reports')}
          tone="butter"
          rotate={-0.6}
          onPress={() => router.push('/reports')}
        />
      </View>
      </Appear>

      <SectionTitle
        action={<LinkAction label={t('home.seeAll')} onPress={() => router.push('/reports')} />}
      >
        {t('home.weeklyUsage')}
      </SectionTitle>
      <SketchCard tone="plain" seed={29} padding={14}>
        {loading ? (
          <SketchSkeleton height={140} radius={10} />
        ) : weekData.length > 0 ? (
          <SketchChart variant="bars" data={weekData} height={132} highlightIndex={weekData.length - 1} />
        ) : (
          <EmptyState art="state-chart" title={t('home.noUsageYet')} body={t('home.noUsageBody')} />
        )}
        <View style={styles.footerRow}>
          <SketchBadge label={`${t('home.streak')}: ${usage.streak}`} tone="mint" icon="flame" />
          <SketchBadge label={formatDuration(usage.weekAverage, locale)} tone="lavender" icon="clock" />
        </View>
      </SketchCard>

      <SectionTitle
        action={<LinkAction label={t('home.seeAll')} onPress={() => router.push('/usage')} />}
      >
        {t('home.mostUsed')}
      </SectionTitle>

      {apps.length > 0 ? (
        <SketchCard tone="plain" seed={43} padding={16}>
          <View style={styles.appsMeta}>
            <Text style={[design.type.label, { color: design.colors.inkSoft, letterSpacing: 1 }]}>
              {t('onboarding.appsToday')}
            </Text>
            <Text style={[design.type.label, { color: design.colors.inkSoft }]}>
              {t('onboarding.appsTotal', {
                time: formatDurationShort(apps.reduce((sum, app) => sum + app.durationSeconds, 0), locale),
              })}
            </Text>
          </View>
          <AppUsageGrid
            apps={apps}
            limit={8}
            locale={locale}
            iconSize={52}
            allowLookup={logoLookup}
          />
          <Text style={[design.type.captionItalic, styles.appsNote, { color: design.colors.inkSoft }]}>
            {t('onboarding.appsDeviceNote')}
          </Text>
        </SketchCard>
      ) : (
        <EmptyState
          art="state-shield"
          title={noData && usage.status !== 'empty' ? t('usage.permissionTitle') : t('home.noUsageYet')}
          body={usage.status === 'empty' ? t('home.noUsageBody') : t('usage.permissionBody')}
          action={
            usage.status === 'empty' || loading ? (
              <SketchButton
                label={t('common.refresh')}
                variant="outline"
                size="sm"
                icon="sparkle"
                onPress={() => void usage.reload()}
                style={{ marginTop: 6 }}
              />
            ) : (
              <SketchButton
                label={t('usage.permissionCta')}
                variant="outline"
                size="sm"
                icon="lock"
                onPress={() => router.push('/permissions')}
                style={{ marginTop: 6 }}
              />
            )
          }
        />
      )}

      {/* Koç notu: yalnızca eldeki gerçek verilerden türetilir. */}
      <SketchCard tone="mint" padding={14} seed={307} rotate={0.5} style={{ marginTop: 14 }}>
        <View style={styles.coachRow}>
          <Illustration name="mascot-guardian" size={66} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('home.coachTitle')}</Text>
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15.5 }]}>
              {usage.overGoal
                ? t('home.coachOver', { time: formatDuration(usage.usedSeconds - goalSeconds, locale) })
                : t('home.coachOk', { time: formatDuration(usage.remainingSeconds, locale) })}
            </Text>
          </View>
        </View>
      </SketchCard>

    </Screen>
  );
}

function QuickAction({
  icon,
  label,
  tone,
  onPress,
  rotate,
}: {
  icon: SketchIconName;
  label: string;
  tone: 'lavender' | 'blush' | 'mint' | 'butter';
  onPress: () => void;
  rotate: number;
}) {
  const design = useDesign();
  return (
    <SketchCard onPress={onPress} tone={tone} padding={12} radius={16} seed={icon.length * 31} rotate={rotate} style={styles.quick}>
      <View style={[styles.quickIcon, { backgroundColor: design.colors.card }]}>
        <SketchIcon name={icon} size={21} color={design.colors.ink} strokeWidth={1.9} />
      </View>
      <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15, lineHeight: 18 }]} numberOfLines={2}>
        {label}
      </Text>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 4 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  appsMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  appsNote: { marginTop: 12, fontSize: 12.5, lineHeight: 17 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quick: { width: '47.9%', minHeight: 96, justifyContent: 'space-between', gap: 8 },
  coachRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quickIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  footerRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
});
