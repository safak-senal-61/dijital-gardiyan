import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchCheckbox,
  SketchIcon,
  SketchInput,
  SketchProgressBar,
  SketchSwitch,
} from '@/components/hand-drawn';
import { EmptyState } from '@/components/layout/Bits';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { pullLimits, pushLimit, removeLimitRemote } from '@/features/limits/limitSync';
import { useLimitsStore, type AppLimit } from '@/features/limits/useLimitsStore';
import { useUsage } from '@/features/usage/useUsage';
import { formatDuration } from '@/lib/format';
import { formatTimeInput, shiftTimeMinutes } from '@/lib/inputMasks';
import { useDesign } from '@/design-system/theme';

const limitOptions = [15, 20, 30, 45, 60] as const;
const weekdayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default function LimitsScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const usage = useUsage();
  const { limits, upsert, remove, toggle, merge } = useLimitsStore();
  const [remote, setRemote] = useState<'idle' | 'synced' | 'local' | 'error'>('idle');

  // Sunucuda kayıtlı limitler varsa yerel listeyle birleştirilir.
  useEffect(() => {
    let alive = true;
    void pullLimits().then((server) => {
      if (!alive) return;
      if (server === null) {
        setRemote('local');
        return;
      }
      if (server.length > 0) merge(server);
      setRemote('synced');
    });
    return () => {
      alive = false;
    };
  }, [merge]);

  const persist = async (limit: AppLimit) => {
    const result = await pushLimit(limit);
    setRemote(result === 'synced' ? 'synced' : result === 'skipped' ? 'local' : 'error');
  };

  const [selectedApp, setSelectedApp] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(30);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [focusLock, setFocusLock] = useState(true);
  const [start, setStart] = useState('22:00');
  const [end, setEnd] = useState('07:00');

  const apps = usage.today?.apps.slice(0, 8) ?? [];
  const current = apps.find((app) => app.appIdentifier === selectedApp);

  const save = async () => {
    if (!current) return;
    const next: AppLimit = {
      appIdentifier: current.appIdentifier,
      displayName: current.displayName,
      dailyLimitSeconds: minutes * 60,
      scheduleStart: start,
      scheduleEnd: end,
      weekdays,
      lockDuringFocus: focusLock,
      enabled: true,
    };
    upsert(next);
    setSelectedApp(null);
    await persist(next);
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('limits.title')}</Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4, fontSize: 15 }]}>
            {t('limits.subtitle')}
          </Text>
        </View>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>

      {remote !== 'idle' ? (
        <View style={{ marginTop: 6 }}>
          <SketchBadge
            label={
              remote === 'synced'
                ? t('limits.remoteSynced')
                : remote === 'error'
                  ? t('limits.remoteError')
                  : t('limits.remoteLocal')
            }
            tone={remote === 'synced' ? 'mint' : remote === 'error' ? 'blush' : 'plain'}
            dot
            dotColor={remote === 'synced' ? design.colors.success : remote === 'error' ? design.colors.danger : design.colors.inkSoft}
          />
        </View>
      ) : null}
      <View style={{ height: 0 }}>
      </View>

      <SketchCard tone="lavender" padding={14} seed={189} rotate={-0.2} style={{ marginTop: 8 }}>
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

      {limits.length > 0 ? (
        <>
          <SectionTitle>{t('limits.active')}</SectionTitle>
          <View style={{ gap: 10 }}>
            {limits.map((limit, index) => (
              <SketchCard key={limit.appIdentifier} tone="plain" padding={14} seed={210 + index * 5} rotate={index % 2 ? 0.4 : -0.4}>
                <View style={styles.rowBetween}>
                  <View style={styles.limitHead}>
                    <View style={[styles.iconWell, { backgroundColor: design.colors.blush }]}>
                      <SketchIcon name="lock" size={17} color={design.colors.ink} strokeWidth={1.7} />
                    </View>
                    <View>
                      <Text style={[design.type.body, { color: design.colors.ink }]}>{limit.displayName}</Text>
                      <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                        {formatDuration(limit.dailyLimitSeconds, locale)}
                        {limit.scheduleStart ? ` · ${limit.scheduleStart}–${limit.scheduleEnd}` : ''}
                      </Text>
                    </View>
                  </View>
                  <SketchSwitch
                    value={limit.enabled}
                    onChange={() => {
                      toggle(limit.appIdentifier);
                      const updated = useLimitsStore.getState().limits.find((l) => l.appIdentifier === limit.appIdentifier);
                      if (updated) void persist(updated);
                    }}
                    label={limit.displayName}
                  />
                </View>

                <View style={{ marginTop: 10 }}>
                  <SketchProgressBar
                    value={
                      usage.today?.apps.find((a) => a.appIdentifier === limit.appIdentifier)
                        ? (usage.today.apps.find((a) => a.appIdentifier === limit.appIdentifier)!.durationSeconds ?? 0) /
                          limit.dailyLimitSeconds
                        : 0
                    }
                    tone="blush"
                    height={10}
                    label={t('limits.dailyLimit')}
                    valueLabel={formatDuration(limit.dailyLimitSeconds, locale)}
                    seed={limit.displayName.length * 13}
                  />
                </View>

                <View style={styles.limitActions}>
                  <SketchBadge
                    label={limit.enabled ? t('limits.enabled') : t('limits.disabled')}
                    tone={limit.enabled ? 'mint' : 'plain'}
                    dot
                    dotColor={limit.enabled ? design.colors.success : design.colors.inkSoft}
                  />
                  <Text
                    onPress={() => {
                      remove(limit.appIdentifier);
                      void removeLimitRemote(limit.appIdentifier);
                    }}
                    accessibilityRole="button"
                    style={[design.type.body, { color: design.colors.danger, fontSize: 14 }]}
                  >
                    {t('common.delete')}
                  </Text>
                </View>
              </SketchCard>
            ))}
          </View>
        </>
      ) : (
        <View style={{ marginTop: 12 }}>
          <EmptyState art="state-shield" title={t('limits.empty')} body={t('limits.emptyBody')} />
        </View>
      )}

      <SectionTitle>{t('limits.add')}</SectionTitle>
      <SketchCard tone="plain" padding={14} seed={181}>
        <Text style={[design.type.label, { color: design.colors.inkSoft, marginBottom: 8 }]}>
          {t('limits.pickApp')}
        </Text>

        {apps.length === 0 ? (
          <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 14.5 }]}>
            {t('limits.needUsage')}
          </Text>
        ) : (
          <View style={styles.appGrid}>
            {apps.map((app) => {
              const active = selectedApp === app.appIdentifier;
              return (
                <SketchCard
                  key={app.appIdentifier}
                  onPress={() => setSelectedApp(app.appIdentifier)}
                  tone={active ? 'lavender' : 'plain'}
                  padding={0}
                  radius={12}
                  seed={app.displayName.length * 7}
                  style={styles.appChip}
                >
                  <View style={styles.appChipInner}>
                    <Text style={[design.type.body, { color: design.colors.ink, fontSize: 14.5 }]} numberOfLines={1}>
                      {app.displayName}
                    </Text>
                    {active ? <SketchIcon name="check" size={14} color={design.colors.success} strokeWidth={2.4} /> : null}
                  </View>
                </SketchCard>
              );
            })}
          </View>
        )}

        <Text style={[design.type.label, { color: design.colors.inkSoft, marginTop: 14, marginBottom: 8 }]}>
          {t('limits.dailyLimit')}
        </Text>
        <View style={styles.chipRow}>
          {limitOptions.map((value, index) => {
            const active = minutes === value;
            return (
              <SketchCard
                key={value}
                onPress={() => setMinutes(value)}
                tone={active ? 'butter' : 'plain'}
                padding={0}
                radius={12}
                seed={40 + index}
                style={styles.minuteChip}
              >
                <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15, lineHeight: 44, textAlign: 'center', minHeight: 44, paddingVertical: 4 }]}>
                  {value}′
                </Text>
              </SketchCard>
            );
          })}
        </View>

        <View style={styles.timeRow}>
          <View style={{ flex: 1, gap: 6 }}>
            <SketchInput
              label={t('limits.from')}
              value={start}
              onChangeText={(next) => setStart(formatTimeInput(next, start))}
              keyboardType="number-pad"
              maxLength={5}
              seed={71}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <SketchButton label="-15'" size="sm" variant="outline" onPress={() => setStart(shiftTimeMinutes(start, -15))} />
              <SketchButton label="+15'" size="sm" variant="outline" onPress={() => setStart(shiftTimeMinutes(start, 15))} />
            </View>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <SketchInput
              label={t('limits.to')}
              value={end}
              onChangeText={(next) => setEnd(formatTimeInput(next, end))}
              keyboardType="number-pad"
              maxLength={5}
              seed={73}
            />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <SketchButton label="-15'" size="sm" variant="outline" onPress={() => setEnd(shiftTimeMinutes(end, -15))} />
              <SketchButton label="+15'" size="sm" variant="outline" onPress={() => setEnd(shiftTimeMinutes(end, 15))} />
            </View>
          </View>
        </View>
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 4 }]}>
          {t('limits.scheduleHint')}
        </Text>

        <Text style={[design.type.label, { color: design.colors.inkSoft, marginTop: 14, marginBottom: 6 }]}>
          {t('limits.weekdays')}
        </Text>
        <View style={styles.weekRow}>
          {weekdayKeys.map((key, index) => {
            const day = index + 1;
            const active = weekdays.includes(day);
            return (
              <SketchCard
                key={key}
                onPress={() =>
                  setWeekdays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
                }
                tone={active ? 'mint' : 'plain'}
                padding={0}
                radius={10}
                seed={90 + index}
                style={styles.weekChip}
              >
                <Text style={[design.type.label, { color: design.colors.ink, fontSize: 9, textAlign: 'center', lineHeight: 32, minHeight: 44, paddingVertical: 6, textAlignVertical: 'center' }]}>
                  {t(`common.weekdaysShort.${key}`)}
                </Text>
              </SketchCard>
            );
          })}
        </View>

        <View style={{ marginTop: 10 }}>
          <SketchCheckbox
            checked={focusLock}
            onChange={setFocusLock}
            label={t('limits.focusLock')}
            description={t('limits.focusLockHint')}
            seed={31}
          />
        </View>

        <View style={{ marginTop: 14 }}>
          <SketchButton
            label={t('limits.save')}
            icon="check"
            fullWidth
            onPress={save}
            disabled={!current}
            accessibilityHint={!current ? t('limits.needApp') : undefined}
          />
        </View>
      </SketchCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  limitHead: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  iconWell: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  limitActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  appGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  appChip: { maxWidth: '100%' },
  appChipInner: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, minHeight: 44 },
  chipRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  minuteChip: { width: 56 },
  timeRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  weekRow: { flexDirection: 'row', gap: 5 },
  weekChip: { flex: 1, minWidth: 44, minHeight: 44, justifyContent: 'center' },
});
