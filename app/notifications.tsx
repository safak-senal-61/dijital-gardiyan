import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchDivider, SketchSwitch } from '@/components/hand-drawn';
import { ListRow } from '@/components/layout/Bits';
import { Reveal } from '@/components/layout/Reveal';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { goToSignIn } from '@/features/auth/useRequireAuth';
import { isApiConfigured } from '@/lib/env';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/features/cloud/useSession';
import {
  getPermissionState,
  openSystemNotificationSettings,
  requestPermission,
  syncNotificationPlan,
  type PermissionState,
} from '@/features/notifications/plan';
import { formatReminderTime } from '@/features/notifications/reminderTime';
import { useDesign } from '@/design-system/theme';
import { useSettingsStore } from '@/store/useSettingsStore';

export default function NotificationsScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'tr' ? 'tr' : 'en';
  const session = useSession();
  const signedIn = session.status === 'signed_in';
  const persona = signedIn ? 'member' : 'guest';

  const {
    notificationsEnabled,
    setNotificationsEnabled,
    reminderEnabled,
    reminderHour,
    reminderMinute,
    setReminder,
    reviveNudges,
    setReviveNudges,
    frequentRevive,
    setFrequentRevive,
  } = useSettingsStore();

  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [planCount, setPlanCount] = useState<number | null>(null);
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState<string | null>(null);

  const refreshPermission = useCallback(async () => {
    setPermission(await getPermissionState());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refreshPermission();
    }, [refreshPermission]),
  );

  // Tercih değişince planı yeniden kur: mükerrer bildirim kalmadan tek plan.
  useEffect(() => {
    if (permission !== 'granted') return undefined;
    let alive = true;
    void syncNotificationPlan({
      persona,
      language,
      hour: reminderHour,
      minute: reminderMinute,
      daily: notificationsEnabled && reminderEnabled,
      revive: notificationsEnabled && reviveNudges,
      frequentRevive,
    }).then((result) => {
      if (!alive) return;
      setPlanCount(result.status === 'scheduled' ? result.count : 0);
    });
    return () => {
      alive = false;
    };
  }, [
    frequentRevive,
    language,
    notificationsEnabled,
    permission,
    persona,
    reminderEnabled,
    reminderHour,
    reminderMinute,
    reviveNudges,
  ]);

  const toggleMaster = async (next: boolean) => {
    if (!next) {
      setNotificationsEnabled(false);
      return;
    }
    setBusy(true);
    const state = await requestPermission();
    setPermission(state);
    setNotificationsEnabled(state === 'granted');
    setBusy(false);
  };

  const status = (() => {
    if (permission === null) return { label: t('notify.statusChecking'), tone: 'plain' as const };
    if (permission === 'granted') return { label: t('notify.statusGranted'), tone: 'mint' as const };
    if (permission === 'denied') return { label: t('notify.statusBlocked'), tone: 'blush' as const };
    if (permission === 'unsupported') return { label: t('notify.statusUnsupported'), tone: 'plain' as const };
    return { label: t('notify.statusAskable'), tone: 'butter' as const };
  })();

  const sendTestPush = async () => {
    if (session.status !== 'signed_in' || !session.accessToken || !isApiConfigured) {
      setTestState('error');
      setTestMessage(t('notify.testNeedsSignIn'));
      return;
    }
    setTestState('sending');
    setTestMessage(null);
    try {
      const result = await api.pushTest(session.accessToken);
      setTestState(result.ok ? 'sent' : 'error');
      setTestMessage(result.ok ? t('notify.testSent') : t('notify.testFailed'));
    } catch (error) {
      setTestState('error');
      setTestMessage(
        error instanceof ApiError && error.code === 'not_configured'
          ? t('notify.testNeedsSignIn')
          : t('notify.testFailed'),
      );
    }
  };

  const shiftHour = (delta: number) => {
    const next = (reminderHour + delta + 24) % 24;
    setReminder(reminderEnabled, next, reminderMinute);
  };

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('notify.title')}</Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4, fontSize: 15 }]}>
            {t('notify.subtitle')}
          </Text>
        </View>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>

      <Reveal delay={0}>
        <SketchCard
          tone={permission === 'granted' ? 'mint' : permission === 'denied' ? 'blush' : 'butter'}
          seed={211}
          padding={16}
          style={{ marginTop: 14 }}
        >
          <View style={styles.headRow}>
            <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('notify.permission')}</Text>
            <SketchBadge label={status.label} tone={status.tone} dot />
          </View>
          <Text style={[design.type.body, { color: design.colors.ink, marginTop: 8, fontSize: 14.5, lineHeight: 20 }]}>
            {permission === 'granted'
              ? t('notify.permissionBodyOn')
              : permission === 'denied'
                ? t('notify.permissionBodyBlocked')
                : t('notify.permissionBodyOff')}
          </Text>
          {permission !== 'granted' ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              <SketchButton
                label={permission === 'denied' ? t('notify.openSystem') : t('notify.allow')}
                icon="bell"
                fullWidth
                disabled={busy}
                onPress={() =>
                  void (permission === 'denied'
                    ? openSystemNotificationSettings()
                    : toggleMaster(true).then(() => refreshPermission()))
                }
              />
              {permission === 'denied' ? (
                <Text style={[design.type.captionItalic, { color: design.colors.inkSoft }]}>
                  {t('notify.blockedHint')}
                </Text>
              ) : null}
            </View>
          ) : null}
        </SketchCard>
      </Reveal>

      <SectionTitle>{t('notify.preferences')}</SectionTitle>
      <SketchCard tone="plain" seed={219} padding={14}>
        <ListRow
          icon="bell"
          title={t('notify.master')}
          subtitle={notificationsEnabled ? t('notify.masterOn') : t('notify.masterOff')}
          right={
            <SketchSwitch
              value={notificationsEnabled}
              onChange={(next) => void toggleMaster(next)}
              label={t('notify.master')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="target"
          title={t('notify.daily')}
          subtitle={formatReminderTime(reminderHour, reminderMinute)}
          right={
            <View style={styles.hourControls}>
              <Text
                onPress={() => shiftHour(-1)}
                accessibilityRole="button"
                accessibilityLabel={t('notify.hourBack')}
                style={[design.type.heading, styles.hourBtn, { color: design.colors.ink }]}
              >
                −
              </Text>
              <SketchSwitch
                value={reminderEnabled && notificationsEnabled}
                onChange={(next) => setReminder(next)}
                label={t('notify.daily')}
              />
              <Text
                onPress={() => shiftHour(1)}
                accessibilityRole="button"
                accessibilityLabel={t('notify.hourForward')}
                style={[design.type.heading, styles.hourBtn, { color: design.colors.ink }]}
              >
                +
              </Text>
            </View>
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="flame"
          title={t('notify.revive')}
          subtitle={t('notify.reviveHint')}
          right={
            <SketchSwitch
              value={reviveNudges && notificationsEnabled}
              onChange={setReviveNudges}
              label={t('notify.revive')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="sparkle"
          title={t('notify.frequent')}
          subtitle={t('notify.frequentHint')}
          right={
            <SketchSwitch
              value={frequentRevive && reviveNudges && notificationsEnabled}
              onChange={setFrequentRevive}
              label={t('notify.frequent')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="shield"
          title={t('notify.systemSettings')}
          subtitle={t('notify.systemSettingsHint')}
          onPress={() => void openSystemNotificationSettings()}
        />
      </SketchCard>

      {signedIn && permission === 'granted' ? (
        <SketchCard tone="plain" seed={231} padding={14} style={{ marginTop: 12 }}>
          <View style={styles.headRow}>
            <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('notify.test')}</Text>
            {testState === 'sent' ? <SketchBadge label={t('notify.testSentBadge')} tone="mint" dot /> : null}
          </View>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: 6, fontSize: 14, lineHeight: 19 }]}>
            {t('notify.testHint')}
          </Text>
          <SketchButton
            label={t('notify.testSend')}
            icon="bell"
            size="sm"
            fullWidth
            disabled={testState === 'sending'}
            style={{ marginTop: 10 }}
            onPress={() => void sendTestPush()}
          />
          {testMessage ? (
            <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
              {testMessage}
            </Text>
          ) : null}
        </SketchCard>
      ) : null}

      <Reveal delay={80}>
        <SketchCard tone={signedIn ? 'sky' : 'lavender'} seed={227} padding={16} style={{ marginTop: 16 }}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>
            {signedIn ? t('notify.personaMember') : t('notify.personaGuest')}
          </Text>
          <Text style={[design.type.body, { color: design.colors.ink, marginTop: 6, fontSize: 14.5, lineHeight: 20 }]}>
            {signedIn ? t('notify.personaMemberBody') : t('notify.personaGuestBody')}
          </Text>
          {!signedIn ? (
            <SketchButton
              label={t('guest.signInCta')}
              icon="user"
              size="sm"
              fullWidth
              style={{ marginTop: 12 }}
              onPress={goToSignIn}
            />
          ) : null}
        </SketchCard>
      </Reveal>

      <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 16, textAlign: 'center' }]}>
        {planCount !== null && planCount > 0
          ? t('notify.planActive', { count: planCount })
          : t('notify.privacyNote')}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 4 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  hourControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hourBtn: { fontSize: 24, paddingHorizontal: 6 },
});
