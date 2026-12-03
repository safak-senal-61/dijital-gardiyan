import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInDown } from 'react-native-reanimated';

import {
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchCheckbox,
  SketchIcon,
  SketchRing,
  SketchSwitch,
} from '@/components/hand-drawn';
import { EmptyState, ListRow } from '@/components/layout/Bits';
import { Screen, SectionTitle, StatTile } from '@/components/layout/Screen';
import { AppLockCard } from '@/features/focus/AppLockCard';
import { remainingMs, useFocusStore } from '@/features/focus/useFocusStore';
import { startFocusBlock } from '@/features/usage/usageModule';
import { useUsage } from '@/features/usage/useUsage';
import { formatClock } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useMotionLevel } from '@/design-system/useMotion';
import { useDesign } from '@/design-system/theme';

const durations = [15, 25, 45, 60, 90] as const;

export default function FocusScreen() {
  const design = useDesign();
  const motionLevel = useMotionLevel();
  const { t } = useTranslation();
  const defaultMinutes = useSettingsStore((s) => s.defaultFocusMinutes);
  const [minutes, setMinutes] = useState(defaultMinutes);
  const [selected, setSelected] = useState<string[]>([]);
  const [pomodoro, setPomodoro] = useState(false);
  const [tick, setTick] = useState(0);
  const usage = useUsage();

  const focus = useFocusStore();
  const {
    status,
    durationSeconds,
    startedAt,
    accumulatedMs,
    completedSessions,
    protectedSessions,
    unprotectedSessions,
    totalFocusSeconds,
    nativeBlockActive,
    lastAwardedXp,
    syncError,
  } = focus;

  useEffect(() => {
    useFocusStore.getState().restore();
  }, []);

  // Sayaç yalnızca oturum açıkken çalışır; boştayken gereksiz render yok.
  useEffect(() => {
    if (status !== 'running' && status !== 'paused') return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  const remaining = useMemo(
    () => remainingMs({ durationSeconds, startedAt, accumulatedMs, status }),
    // `setTick` her saniye render tetikler; kalan süre bu yüzden yeniden hesaplanır.
    [durationSeconds, startedAt, accumulatedMs, status, tick],
  );

  const progress = durationSeconds > 0 ? 1 - remaining / (durationSeconds * 1000) : 0;
  const elapsed = Math.max(0, Math.round((durationSeconds * 1000 - remaining) / 1000));
  const xp = Math.floor(elapsed / 60);

  const apps = usage.today?.apps.slice(0, 5) ?? [];
  const isActive = status === 'running' || status === 'paused';

  return (
    <Screen tabBarSpace>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40 }]}>{t('focus.title')}</Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4 }]}>{t('focus.subtitle')}</Text>
        </View>
      </View>

      <AppLockCard />

      {isActive ? (
        <Animated.View entering={motionLevel === 'off' ? undefined : FadeInDown.duration(320)}>
          <SketchCard
            tone={status === 'paused' ? 'butter' : 'lavender'}
            seed={77}
            padding={20}
            rotate={-0.5}
            hatch
            style={{ marginTop: 16 }}
          >
            <View style={styles.centerColumn}>
              <SketchRing progress={progress} size={236} thickness={14} seed={41}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[design.type.heading, { color: design.colors.ink, fontSize: 44, lineHeight: 52, includeFontPadding: false, paddingHorizontal: 8 }]}
                >
                  {formatClock(Math.ceil(remaining / 1000))}
                </Text>
                <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 9 }]}>
                  {status === 'paused' ? t('focus.pause') : t('focus.running')}
                </Text>
              </SketchRing>

              <View style={styles.badgeRow}>
                {/* Yaklaşık: gerçek XP oturum bitince sunucudan gelir. */}
                <SketchBadge label={`≈${xp} XP`} tone="butter" icon="sparkle" />
                <SketchBadge
                  label={nativeBlockActive ? t('focus.blocked') : t('focus.noBlock')}
                  tone={nativeBlockActive ? 'mint' : 'blush'}
                  icon={nativeBlockActive ? 'lock' : 'unlock'}
                />
              </View>

              {syncError ? (
                <Text style={[design.type.captionItalic, styles.warnNote, { color: design.colors.warning }]}>
                  {t('focus.xpNotSynced', { error: syncError })}
                </Text>
              ) : null}

              {!nativeBlockActive ? (
                <Text style={[design.type.captionItalic, styles.warnNote, { color: design.colors.warning }]}>
                  {t('focus.realBlockInfo')}
                </Text>
              ) : null}

              {unprotectedSessions > 0 ? (
                <Text style={[design.type.captionItalic, styles.warnNote, { color: design.colors.inkSoft }]}>
                  {t('focus.unprotectedNote', { count: unprotectedSessions, protected: protectedSessions })}
                </Text>
              ) : null}

              <View style={styles.actions}>
                {status === 'running' ? (
                  <SketchButton label={t('focus.pause')} icon="pause" variant="outline" onPress={focus.pause} />
                ) : (
                  <SketchButton label={t('focus.resume')} icon="play" onPress={focus.resume} />
                )}
                <SketchButton
                  label={t('focus.stop')}
                  variant="danger"
                  icon="check"
                  onPress={() => void focus.finish(elapsed, elapsed >= durationSeconds)}
                />
              </View>
            </View>
          </SketchCard>
        </Animated.View>
      ) : (
        <>
          {status === 'completed' ? (
            <SketchCard tone="mint" seed={101} padding={18} rotate={-0.6} hatch style={{ marginTop: 14 }}>
              <View style={styles.centerColumn}>
                <SketchIcon name="check" size={34} color={design.colors.success} strokeWidth={2.4} />
                <Text style={[design.type.heading, { color: design.colors.ink, marginTop: 6 }]}>
                  {t('focus.completed')}
                </Text>
                <Text style={[design.type.body, { color: design.colors.inkSoft, textAlign: 'center' }]}>
                  {lastAwardedXp !== null
                    ? t('focus.xpEarned', { xp: lastAwardedXp })
                    : syncError
                      ? t('focus.xpNotSynced', { error: syncError })
                      : t('focus.xpUnsaved')}
                </Text>
              </View>
            </SketchCard>
          ) : null}

          <SectionTitle>{t('focus.duration')}</SectionTitle>
          <View style={styles.durationRow}>
            {durations.map((value, index) => {
              const active = minutes === value;
              return (
                <SketchCard
                  key={value}
                  onPress={() => setMinutes(value)}
                  tone={active ? 'lavender' : 'plain'}
                  padding={0}
                  radius={14}
                  seed={30 + index * 3}
                  rotate={index % 2 === 0 ? -0.8 : 0.7}
                  style={[styles.durationCard, active ? styles.durationActive : null]}
                  accessibilityLabel={`${value} ${t('common.minutesShort', { count: value })}`}
                >
                  <Text
                    style={[
                      design.type.heading,
                      { color: design.colors.ink, fontSize: 20, textAlign: 'center', lineHeight: 46 },
                    ]}
                  >
                    {value}
                  </Text>
                </SketchCard>
              );
            })}
          </View>
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 4 }]}>
            {t('common.minutesShort', { count: minutes })}
          </Text>

          <SketchCard tone="plain" seed={88} padding={14} style={{ marginTop: 14 }}>
            <ListRow icon="book" title={t('focus.pomodoro')} subtitle={t('focus.break')} right={<SketchSwitch value={pomodoro} onChange={setPomodoro} label={t('focus.pomodoro')} />} />
          </SketchCard>

          <SectionTitle>{t('focus.blocked')}</SectionTitle>
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginBottom: 8 }]}>
            {t('focus.blockedHint')}
          </Text>
          {apps.length > 0 ? (
            <SketchCard tone="plain" seed={91} padding={14}>
              {apps.map((app) => (
                <SketchCheckbox
                  key={app.appIdentifier}
                  checked={selected.includes(app.appIdentifier)}
                  onChange={(next) =>
                    setSelected((prev) =>
                      next ? [...prev, app.appIdentifier] : prev.filter((id) => id !== app.appIdentifier),
                    )
                  }
                  label={app.displayName}
                  description={t('common.minutesShort', { count: Math.round(app.durationSeconds / 60) })}
                  seed={app.displayName.length * 9}
                />
              ))}
            </SketchCard>
          ) : (
            <EmptyState
              aiArt="ai-focus"
              title={t('usage.empty')}
              body={t('focus.blockedHint')}
            />
          )}

          <View style={styles.startWrap}>
            <SketchButton
              label={t('focus.start')}
              icon="play"
              size="lg"
              fullWidth
              onPress={async () => {
                const blockActive =
                  selected.length > 0 ? await startFocusBlock(selected, minutes * 60).catch(() => false) : false;
                await focus.start(minutes, selected, blockActive);
              }}
            />
          </View>
        </>
      )}

      <View style={styles.statRow}>
        <StatTile label={t('focus.completed')} value={`${completedSessions}`} tone="mint" rotate={-0.4} />
        <StatTile
          label={t('home.focusTime')}
          value={`${Math.round(totalFocusSeconds / 60)} dk`}
          tone="lavender"
          rotate={0.3}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 2 },
  centerColumn: { alignItems: 'center', gap: 8 },
  badgeRow: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' },
  warnNote: { textAlign: 'center', paddingHorizontal: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' },
  durationRow: { flexDirection: 'row', gap: 7 },
  durationCard: { flex: 1, justifyContent: 'center' },
  durationActive: { transform: [{ scale: 1.03 }] },
  startWrap: { marginTop: 18 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
});
