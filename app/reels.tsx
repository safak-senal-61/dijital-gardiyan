import { router } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchChart,
  SketchDivider,
  SketchProgressBar,
  SketchSkeleton,
  SketchSwitch,
} from '@/components/hand-drawn';
import { EmptyState } from '@/components/layout/Bits';
import { Screen, SectionTitle, StatTile } from '@/components/layout/Screen';
import {
  isReelsNativeAvailable,
  openReelsAccessibilitySettings,
  resetReelsToday,
  setReelsSettings,
  type ReelsDashboard,
  type ReelsSettings,
} from '@/features/reels/reelsModule';
import { useReelsDashboard } from '@/features/reels/useReelsDashboard';
import { formatDuration } from '@/lib/format';
import { useDesign } from '@/design-system/theme';

const limitOptions = [0, 15, 30, 45, 60, 90] as const;
const breakOptions = [1, 3, 5, 10, 15] as const;
const warningOptions = [50, 70, 80, 90] as const;

export default function ReelsScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const { data, loading, refreshing, error, refresh } = useReelsDashboard();
  const [saving, setSaving] = useState(false);

  const save = useCallback(
    async (patch: Partial<ReelsSettings>) => {
      if (saving) return;
      setSaving(true);
      try {
        await setReelsSettings(patch);
        await refresh();
      } catch {
        // Native hata UI'yı kilitlemez; mevcut değerler korunur.
      } finally {
        setSaving(false);
      }
    },
    [refresh, saving],
  );

  const confirmReset = () => {
    Alert.alert(t('reels.resetTitle'), t('reels.resetBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('reels.resetConfirm'),
        style: 'destructive',
        onPress: () => {
          void resetReelsToday().then(() => refresh());
        },
      },
    ]);
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('reels.title')}</Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4, fontSize: 15 }]}>
            {t('reels.subtitle')}
          </Text>
        </View>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>

      {!isReelsNativeAvailable || Platform.OS !== 'android' ? (
        <EmptyState art="state-shield" title={t('reels.unavailableTitle')} body={t('reels.unavailableBody')} />
      ) : loading && !data ? (
        <SketchCard tone="plain" padding={16} seed={301}>
          <SketchSkeleton width={150} height={44} />
          <SketchSkeleton height={110} radius={12} style={{ marginTop: 12 }} />
        </SketchCard>
      ) : error && !data ? (
        <SketchCard tone="blush" padding={16} seed={303}>
          <Text style={[design.type.body, { color: design.colors.ink }]}>{t('reels.error')}</Text>
          <SketchButton label={t('common.retry')} size="sm" onPress={() => void refresh()} style={{ marginTop: 10 }} />
        </SketchCard>
      ) : data ? (
        <ReelsContent
          data={data}
          saving={saving}
          refreshing={refreshing}
          onSave={save}
          onRefresh={() => void refresh()}
          onReset={confirmReset}
        />
      ) : null}
    </Screen>
  );
}

function ReelsContent({
  data,
  saving,
  refreshing,
  onSave,
  onRefresh,
  onReset,
}: {
  data: ReelsDashboard;
  saving: boolean;
  refreshing: boolean;
  onSave: (patch: Partial<ReelsSettings>) => void;
  onRefresh: () => void;
  onReset: () => void;
}) {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const { today, settings, decision, diagnostics, permissions, weekly, monthly, sessions } = data;
  const limit = decision.limit;
  const progress = limit > 0 ? today.totalReels / limit : 0;
  const breakActive = decision.blocked && decision.breakEndMs > Date.now();
  const breakTime = breakActive
    ? new Date(decision.breakEndMs).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const status = !settings.trackingEnabled
    ? { label: t('reels.statusTrackingOff'), tone: 'plain' as const }
    : !settings.enforcementEnabled
      ? { label: t('reels.statusTrackingOnly'), tone: 'mint' as const }
      : breakActive
        ? { label: t('reels.statusBreak'), tone: 'blush' as const }
        : decision.releasedForToday
          ? { label: t('reels.statusReleased'), tone: 'sky' as const }
          : decision.reached
            ? { label: t('reels.statusLimitReached'), tone: 'blush' as const }
            : { label: t('reels.statusActive'), tone: 'butter' as const };

  const weeklyData = (weekly?.days ?? []).map((day, index) => ({
    label: day.date.slice(5),
    value: day.totalReels,
    tone: (['lavender', 'mint', 'butter', 'sky', 'peach', 'blush', 'lavender'] as const)[index % 7]!,
  }));

  return (
    <>
      {!permissions.accessibilityEnabled ? (
        <SketchCard tone="blush" padding={14} seed={305} rotate={-0.3}>
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>
            {t('reels.accessibilityTitle')}
          </Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: 4, fontSize: 14.5 }]}>
            {t('reels.accessibilityBody')}
          </Text>
          <SketchButton
            label={t('reels.accessibilityCta')}
            size="sm"
            onPress={() => void openReelsAccessibilitySettings()}
            style={{ marginTop: 10 }}
          />
        </SketchCard>
      ) : !permissions.serviceRunning ? (
        <SketchCard tone="butter" padding={14} seed={307} rotate={0.3}>
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>
            {t('reels.serviceStoppedTitle')}
          </Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: 4, fontSize: 14.5 }]}>
            {t('reels.serviceStoppedBody')}
          </Text>
          <SketchButton
            label={t('reels.accessibilityCta')}
            size="sm"
            variant="outline"
            onPress={() => void openReelsAccessibilitySettings()}
            style={{ marginTop: 10 }}
          />
        </SketchCard>
      ) : null}

      {!permissions.instagramInstalled ? (
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('reels.instagramMissing')}
        </Text>
      ) : null}

      <SketchCard tone="lavender" padding={16} seed={311} rotate={0.4} hatch>
        <View style={styles.rowBetween}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('common.today')}</Text>
          <View style={styles.badgeRow}>
            <SketchBadge label={status.label} tone={status.tone} dot dotColor={design.colors.inkSoft} />
          </View>
        </View>
        <Text style={[design.type.numberHero, { color: design.colors.ink, marginTop: 2 }]}>
          {today.totalReels}
        </Text>
        <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4, fontSize: 14.5 }]}>
          {limit > 0 ? t('reels.todayOfLimit', { count: today.totalReels, limit }) : t('reels.todayNoLimit', { count: today.totalReels })}
        </Text>
        {limit > 0 ? (
          <View style={{ marginTop: 10 }}>
            <SketchProgressBar
              value={progress}
              overLimit={today.totalReels >= limit}
              tone={today.totalReels >= limit ? 'blush' : 'mint'}
              label={t('reels.limitLabel', { limit })}
              valueLabel={t('reels.remainingLabel', { count: Math.max(0, limit - today.totalReels) })}
              seed={313}
            />
          </View>
        ) : (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>
            {t('reels.limitOff')}
          </Text>
        )}
        {breakTime ? (
          <Text style={[design.type.caption, { color: design.colors.danger, marginTop: 8 }]}>
            {t('reels.breakUntil', { time: breakTime })}
          </Text>
        ) : null}
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('reels.todayMeta', {
            duration: formatDuration(today.reelsDurationMs / 1000, locale),
            sessions: today.sessionCount,
          })}
        </Text>
      </SketchCard>

      <View style={styles.statRow}>
        <StatTile label={t('reels.remaining')} value={String(Math.max(0, decision.remaining))} tone="mint" rotate={-0.4} />
        <StatTile label={t('reels.weeklyShort')} value={String(weekly?.totalReels ?? 0)} tone="butter" rotate={0.3} />
        <StatTile label={t('reels.monthlyShort')} value={String(monthly?.totalReels ?? 0)} tone="sky" rotate={-0.2} />
      </View>

      <SectionTitle
        action={
          <SketchButton
            label={refreshing ? t('common.loading') : t('common.refresh')}
            variant="ghost"
            size="sm"
            loading={refreshing}
            onPress={onRefresh}
          />
        }
      >
        {t('reels.settingsTitle')}
      </SectionTitle>
      <SketchCard tone="plain" padding={14} seed={317}>
        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[design.type.body, { color: design.colors.ink }]}>{t('reels.tracking')}</Text>
            <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
              {t('reels.trackingBody')}
            </Text>
          </View>
          <SketchSwitch
            value={settings.trackingEnabled}
            disabled={saving}
            onChange={(next) => onSave({ trackingEnabled: next })}
            label={t('reels.tracking')}
          />
        </View>
        <SketchDivider style={{ marginVertical: 10 }} />
        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[design.type.body, { color: design.colors.ink }]}>{t('reels.enforcement')}</Text>
            <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
              {t('reels.enforcementBody')}
            </Text>
          </View>
          <SketchSwitch
            value={settings.enforcementEnabled}
            disabled={saving || !settings.trackingEnabled}
            onChange={(next) => onSave({ enforcementEnabled: next })}
            label={t('reels.enforcement')}
          />
        </View>
        {!settings.enforcementEnabled ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 10 }]}>
            {t('reels.enforcementOffHint')}
          </Text>
        ) : null}
      </SketchCard>

      <SectionTitle>{t('reels.limitTitle')}</SectionTitle>
      <SketchCard tone="plain" padding={14} seed={321}>
        <Text style={[design.type.label, { color: design.colors.inkSoft, marginBottom: 3 }]}>{t('reels.limitTitle')}</Text>
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginBottom: 8 }]}>{t('reels.limitBody')}</Text>
        <ChipRow
          values={limitOptions}
          active={settings.dailyLimit}
          suffix={t('reels.minuteSuffix')}
          disabled={saving}
          onPick={(value) => onSave({ dailyLimit: value })}
          zeroLabel={t('reels.limitOffShort')}
        />

        <Text style={[design.type.label, { color: design.colors.inkSoft, marginTop: 14, marginBottom: 8 }]}>
          {t('reels.breakTitle')}
        </Text>
        <ChipRow
          values={breakOptions}
          active={settings.breakMinutes}
          suffix={t('reels.minuteSuffix')}
          disabled={saving}
          onPick={(value) => onSave({ breakMinutes: value })}
        />

        <Text style={[design.type.label, { color: design.colors.inkSoft, marginTop: 14, marginBottom: 8 }]}>
          {t('reels.warningTitle')}
        </Text>
        <ChipRow
          values={warningOptions}
          active={settings.warningThresholdPercent}
          suffix="%"
          disabled={saving}
          onPick={(value) => onSave({ warningThresholdPercent: value })}
        />
      </SketchCard>

      <SectionTitle>{t('reels.weeklyTitle')}</SectionTitle>
      <SketchCard tone="plain" padding={14} seed={325}>
        {weeklyData.length > 0 && (weekly?.totalReels ?? 0) > 0 ? (
          <SketchChart variant="bars" data={weeklyData} height={130} highlightIndex={weeklyData.length - 1} formatValue={(v) => `${v} Reels`} />
        ) : (
          <Text style={[design.type.body, { color: design.colors.inkSoft }]}>{t('reels.weeklyEmpty')}</Text>
        )}
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('reels.weeklyMeta', {
            total: weekly?.totalReels ?? 0,
            sessions: weekly?.totalSessions ?? 0,
            average: (weekly?.dailyAverage ?? 0).toFixed(1),
          })}
        </Text>
      </SketchCard>

      <SectionTitle>{t('reels.sessionsTitle')}</SectionTitle>
      <SketchCard tone="plain" padding={12} seed={329}>
        {sessions.length === 0 ? (
          <Text style={[design.type.body, { color: design.colors.inkSoft }]}>{t('reels.sessionsEmpty')}</Text>
        ) : (
          sessions.slice(0, 5).map((session, index) => {
            const start = new Date(session.startMs).toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <View key={session.id}>
                <View style={styles.sessionRow}>
                  <Text style={[design.type.body, { color: design.colors.ink, fontSize: 14.5 }]}>
                    {t('reels.sessionLine', {
                      time: start,
                      count: session.reelsCount,
                      duration: formatDuration(session.durationMs / 1000, locale),
                    })}
                  </Text>
                </View>
                {index < Math.min(5, sessions.length) - 1 ? <SketchDivider style={{ marginVertical: 4 }} /> : null}
              </View>
            );
          })
        )}
      </SketchCard>

      <SectionTitle>{t('reels.diagnosticsTitle')}</SectionTitle>
      <SketchCard tone="plain" padding={14} seed={333}>
        <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
          {t('reels.diagnosticsService', { status: diagnostics.serviceRunning ? t('reels.diagnosticsRunning') : t('reels.diagnosticsStopped') })}
        </Text>
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
          {t('reels.diagnosticsState', {
            state: diagnostics.state,
            confidence: Math.round(diagnostics.screenConfidence * 100),
          })}
        </Text>
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
          {t('reels.diagnosticsPager', {
            index: diagnostics.pagerIndex ?? '—',
            age: diagnostics.observationAgeMs >= 0 ? Math.round(diagnostics.observationAgeMs / 1000) : '—',
          })}
        </Text>
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('reels.diagnosticsNote')}
        </Text>
      </SketchCard>

      <SectionTitle>{t('reels.resetTitle')}</SectionTitle>
      <Pressable onPress={onReset} accessibilityRole="button" style={{ marginBottom: 16 }}>
        <Text style={[design.type.body, { color: design.colors.danger, fontSize: 14.5 }]}>{t('reels.resetLink')}</Text>
      </Pressable>
    </>
  );
}

function ChipRow({
  values,
  active,
  suffix,
  disabled,
  onPick,
  zeroLabel,
}: {
  values: readonly number[];
  active: number;
  suffix: string;
  disabled: boolean;
  onPick: (value: number) => void;
  zeroLabel?: string;
}) {
  const design = useDesign();
  return (
    <View style={styles.chipWrap}>
      {values.map((value, index) => {
        const selected = active === value;
        return (
          <SketchCard
            key={value}
            onPress={() => {
              if (!disabled) onPick(value);
            }}
            tone={selected ? 'butter' : 'plain'}
            padding={0}
            radius={12}
            seed={60 + index * 3}
            style={styles.chip}
          >
            <Text
              style={[
                design.type.body,
                {
                  color: design.colors.ink,
                  fontSize: 14.5,
                  lineHeight: 42,
                  minHeight: 42,
                  textAlign: 'center',
                  opacity: disabled ? 0.55 : 1,
                },
              ]}
            >
              {value === 0 && zeroLabel ? zeroLabel : `${value}${suffix}`}
            </Text>
          </SketchCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minWidth: 58, flexGrow: 1 },
  sessionRow: { paddingVertical: 4 },
});
