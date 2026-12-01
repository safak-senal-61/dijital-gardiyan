import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchChart,
  SketchDivider,
  SketchProgressBar,
  SketchRing,
} from '@/components/hand-drawn';
import { AppUsageRow, DemoTag, EmptyState } from '@/components/layout/Bits';
import { TabBarOverlay } from '@/components/layout/TabBarOverlay';
import { Screen, SectionTitle, StatList } from '@/components/layout/Screen';
import { byCategory, totalSeconds, weeklyAverage } from '@/features/usage/analytics';
import { useSession } from '@/features/cloud/useSession';
import { buildReportHtml, exportReportPdf } from '@/features/reports/pdf';
import { useServerWeeklySummary } from '@/features/reports/useServerWeeklySummary';
import { buildUsageCsv, exportUsageCsv } from '@/features/usage/exportCsv';
import { useUsage } from '@/features/usage/useUsage';
import { api, isApiConfigured } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

const dayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const ranges = ['day', 'week', 'month'] as const;

export default function ReportsScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const usage = useUsage();
  const goalSeconds = useSettingsStore((s) => s.dailyGoalSeconds);
  const [range, setRange] = useState<(typeof ranges)[number]>('week');
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'downloaded' | 'shared' | 'unsupported' | 'empty'>('idle');
  const serverWeekly = useServerWeeklySummary();
  const [pdfState, setPdfState] = useState<'idle' | 'busy' | 'shared' | 'saved' | 'empty' | 'error'>('idle');
  const session = useSession();
  const token = session.status === 'signed_in' ? session.accessToken : null;
  const [cloudState, setCloudState] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle');
  const [cloudReports, setCloudReports] = useState<{ name: string; size: number; uploadedAt: string }[]>([]);

  useEffect(() => {
    if (!token || !isApiConfigured) return;
    let alive = true;
    void api
      .listCloudReports(token)
      .then((res) => {
        if (alive) setCloudReports(res.reports);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);

  const onSaveCloudReport = async () => {
    if (!token || !isApiConfigured || usage.week.length === 0) return;
    setCloudState('busy');
    try {
      const html = buildReportHtml(usage.week, {
        goalSeconds,
        locale,
        generatedAt: new Date(),
        labels: {
          title: t('reports.pdfTitle'),
          period: t('reports.pdfPeriod'),
          generated: t('reports.pdfGenerated'),
          total: t('reports.weekTotal'),
          dailyAverage: t('reports.dailyAverage'),
          goal: t('home.goal'),
          days: t('reports.days'),
          app: t('reports.app'),
          duration: t('reports.duration'),
          share: t('reports.share'),
          empty: t('reports.exportEmpty'),
          footer: t('reports.pdfFooter'),
        },
      });
      await api.saveReportToCloud(token, 'html', html);
      const list = await api.listCloudReports(token);
      setCloudReports(list.reports);
      setCloudState('saved');
    } catch {
      setCloudState('error');
    }
  };

  const onExport = async () => {
    if (usage.week.length === 0) {
      setExportState('empty');
      return;
    }
    setExportState('busy');
    try {
      const csv = buildUsageCsv(usage.week, goalSeconds, locale);
      const result = await exportUsageCsv(csv);
      setExportState(result);
    } catch {
      setExportState('unsupported');
    }
  };

  const onExportPdf = async () => {
    if (usage.week.length === 0) {
      setPdfState('empty');
      return;
    }
    setPdfState('busy');
    const html = buildReportHtml(usage.week, {
      goalSeconds,
      locale,
      generatedAt: new Date(),
      labels: {
        title: t('reports.pdfTitle'),
        period: t('reports.pdfPeriod'),
        generated: t('reports.pdfGenerated'),
        total: t('reports.weekTotal'),
        dailyAverage: t('reports.dailyAverage'),
        goal: t('home.goal'),
        days: t('reports.days'),
        app: t('reports.app'),
        duration: t('reports.duration'),
        share: t('reports.share'),
        empty: t('reports.exportEmpty'),
        footer: t('reports.pdfFooter'),
      },
    });
    const result = await exportReportPdf(html);
    setPdfState(result.status === 'shared' ? 'shared' : result.status === 'saved' ? 'saved' : result.status === 'unsupported' ? 'error' : 'error');
  };

  const weekTotal = usage.week.reduce((sum, day) => sum + totalSeconds(day), 0);
  const average = weeklyAverage(usage.week);
  const goodDays = usage.week.filter((day) => totalSeconds(day) > 0 && totalSeconds(day) <= goalSeconds).length;
  const categories = byCategory(usage.today);
  const apps = usage.today?.apps.slice(0, 5) ?? [];
  const maxApp = apps[0]?.durationSeconds ?? 1;

  const weeklySeries = useMemo(
    () =>
      usage.week.map((day, index) => ({
        label: t(`common.weekdaysShort.${dayKeys[index] ?? 'mon'}`),
        value: Math.round(totalSeconds(day) / 60),
        tone: index === usage.week.length - 1 ? ('lavender' as const) : ('mint' as const),
      })),
    [t, usage.week],
  );

  const monthSeries = useMemo(() => {
    // Aylık görünüm yalnızca elimizdeki günlerle çizilir; eksik gün uydurulmaz.
    if (usage.week.length === 0) return [];
    return usage.week.map((day) => ({
      label: day.date.slice(8, 10),
      value: Math.round(totalSeconds(day) / 60),
    }));
  }, [usage.week]);

  return (
    <>
    <Screen tabBarSpace contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('home.reports')}</Text>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>
      {usage.isDemo ? <DemoTag label={t('common.demo')} /> : null}

      <View style={styles.rangeRow}>
        {ranges.map((value) => {
          const active = range === value;
          return (
            <SketchCard
              key={value}
              onPress={() => setRange(value)}
              tone={active ? 'lavender' : 'plain'}
              padding={0}
              radius={12}
              seed={value.length * 17}
              style={styles.rangeCard}
            >
              <Text style={[design.type.label, { color: design.colors.ink, fontSize: 10, lineHeight: 44, textAlign: 'center' }]}>
                {t(`common.${value}`)}
              </Text>
            </SketchCard>
          );
        })}
      </View>

      <View style={{ marginTop: 12, gap: 6 }}>
        <SketchButton
          label={exportState === 'busy' ? t('reports.exporting') : t('reports.exportCsv')}
          variant="outline"
          icon="share"
          onPress={onExport}
          loading={exportState === 'busy'}
          disabled={exportState === 'busy'}
          fullWidth
        />
        <SketchButton
          label={pdfState === 'busy' ? t('reports.exporting') : t('reports.exportPdf')}
          variant="outline"
          icon="document"
          onPress={() => void onExportPdf()}
          loading={pdfState === 'busy'}
          disabled={pdfState === 'busy'}
          fullWidth
        />
        {pdfState !== 'idle' && pdfState !== 'busy' ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, textAlign: 'center' }]}>
            {pdfState === 'empty'
              ? t('reports.exportEmpty')
              : pdfState === 'error'
                ? t('reports.exportFailed')
                : t('reports.exportShared')}
          </Text>
        ) : null}
        {exportState !== 'idle' && exportState !== 'busy' ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, textAlign: 'center' }]}>
            {exportState === 'downloaded'
              ? t('reports.exportDownloaded')
              : exportState === 'shared'
                ? t('reports.exportShared')
                : exportState === 'empty'
                  ? t('reports.exportEmpty')
                  : t('reports.exportFailed')}
          </Text>
        ) : null}
      </View>

      {usage.week.length === 0 ? (
        <View style={{ marginTop: 12 }}>
          <EmptyState art="state-chart" title={t('home.noUsageYet')} body={t('home.noUsageBody')} />
        </View>
      ) : (
        <>
          <SketchCard tone="butter" padding={16} seed={231} rotate={-0.5} style={{ marginTop: 12 }} hatch>
            <View style={styles.heroRow}>
              <View style={{ flex: 1 }}>
                <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('reports.weekTotal')}</Text>
                <Text style={[design.type.numberHero, { color: design.colors.ink }]}>
                  {formatDuration(weekTotal, locale)}
                </Text>
                <SketchBadge
                  label={t('reports.goalDays', { count: goodDays, total: usage.week.length })}
                  tone="mint"
                  icon="check"
                />
              </View>
              <SketchRing progress={goodDays / Math.max(1, usage.week.length)} size={96} thickness={11} seed={33}>
                <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 22 }]}>{goodDays}</Text>
                <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 7.5 }]}>{t('common.daysShort')}</Text>
              </SketchRing>
            </View>
          </SketchCard>

          <StatList
            items={[
              { label: t('home.weekAvg'), value: formatDuration(average, locale), tone: 'mint' },
              { label: t('reports.bestDay'), value: formatDuration(Math.min(...usage.week.map(totalSeconds)), locale), tone: 'sky' },
              { label: t('home.streak'), value: `${usage.streak}`, tone: 'lavender' },
            ]}
          />

          {serverWeekly && serverWeekly.summary.daysTracked > 0 ? (
            <SketchCard tone="sky" padding={14} seed={257} style={{ marginTop: 10 }}>
              <View style={styles.heroRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('reports.serverTitle')}</Text>
                  <Text style={[design.type.heading, { color: design.colors.ink }]}>
                    {t('reports.serverScore')}: {serverWeekly.summary.score}
                  </Text>
                  <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                    {t('reports.serverDays', {
                      met: serverWeekly.summary.daysGoalMet,
                      tracked: serverWeekly.summary.daysTracked,
                    })}
                  </Text>
                </View>
                {serverWeekly.summary.improved ? (
                  <SketchBadge label={t('reports.serverImproved')} tone="mint" icon="calendar" />
                ) : null}
              </View>
              <Text style={[design.type.caption, { color: design.colors.inkFaint, marginTop: 6 }]}>
                {serverWeekly.sealedByCron ? t('reports.serverSealed') : t('reports.serverLive')}
              </Text>
            </SketchCard>
          ) : null}

          <SectionTitle>{t('reports.chart')}</SectionTitle>
          <SketchCard tone="plain" padding={14} seed={241}>
            {range === 'month' ? (
              <SketchChart variant="line" data={monthSeries} height={140} formatValue={(v) => `${v} dk`} />
            ) : (
              <SketchChart variant="bars" data={weeklySeries} height={140} highlightIndex={weeklySeries.length - 1} />
            )}
            <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 6 }]}>
              {t('reports.onlyStored')}
            </Text>
          </SketchCard>

          <SectionTitle>{t('usage.byCategory')}</SectionTitle>
          <SketchCard tone="plain" padding={14} seed={251}>
            <SketchChart
              variant="donut"
              data={categories.slice(0, 4).map((category, index) => ({
                label: t(`usage.cat.${category.category}`, { defaultValue: category.category }),
                value: category.seconds,
                tone: (['lavender', 'mint', 'butter', 'blush'] as const)[index % 4]!,
              }))}
              size={140}
              centerValue={formatDuration(totalSeconds(usage.today), locale)}
              centerLabel={t('common.today')}
            />
          </SketchCard>

          <SectionTitle>{t('usage.byApp')}</SectionTitle>
          <SketchCard tone="plain" padding={14} seed={261}>
            {apps.map((app, index) => (
              <View key={app.appIdentifier}>
                <AppUsageRow
                  name={app.displayName}
                  seconds={app.durationSeconds}
                  maxSeconds={maxApp}
                  label={formatDuration(app.durationSeconds, locale)}
                  tone={(['mint', 'lavender', 'butter', 'sky', 'peach'] as const)[index % 5]!}
                />
                {index < apps.length - 1 ? <SketchDivider style={{ marginVertical: 2 }} /> : null}
              </View>
            ))}
            <View style={{ marginTop: 10 }}>
              <SketchProgressBar
                value={usage.compliance}
                tone="mint"
                label={t('home.goal')}
                valueLabel={formatDuration(goalSeconds, locale)}
                seed={271}
              />
            </View>
          </SketchCard>

          <SketchCard tone="sky" padding={14} seed={281} rotate={0.4} style={{ marginTop: 16 }}>
            <Text style={[design.type.body, { color: design.colors.ink, fontSize: 14.5 }]}>
              {t('reports.pdfUnavailable')}
            </Text>
          </SketchCard>

          {token && isApiConfigured ? (
            <>
              <SectionTitle>Bulut Raporları (R2)</SectionTitle>
              <SketchCard tone="plain" padding={14} seed={291}>
                <SketchButton
                  label={
                    cloudState === 'busy'
                      ? t('common.loading')
                      : cloudState === 'saved'
                        ? 'Rapor R2 buluta kaydedildi'
                        : cloudState === 'error'
                          ? 'Bulut kaydı başarısız'
                          : 'Raporu Buluta Kaydet (R2)'
                  }
                  onPress={() => void onSaveCloudReport()}
                  loading={cloudState === 'busy'}
                  variant="outline"
                  fullWidth
                />
                {cloudReports.length > 0 ? (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {cloudReports.slice(0, 5).map((item) => (
                      <Text key={item.name} style={[design.type.caption, { color: design.colors.inkSoft }]}>
                        • {item.name} ({Math.max(1, Math.round(item.size / 1024))} KB)
                      </Text>
                    ))}
                  </View>
                ) : null}
              </SketchCard>
            </>
          ) : null}
        </>
      )}
    </Screen>
    <TabBarOverlay activeKey="usage" />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 8 },
  rangeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rangeCard: { flex: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
});
