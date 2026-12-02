import { useSegments } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchIcon } from '@/components/hand-drawn';
import { SketchModal } from '@/components/hand-drawn';
import { useSession } from '@/features/cloud/useSession';
import { useDesign } from '@/design-system/theme';
import { useSettingsStore } from '@/store/useSettingsStore';
import { NUDGE_COOLDOWN_MS, NUDGE_MUTE_MS, NUDGE_SNOOZE_MS, useNotifyStore } from '@/store/useNotifyStore';

import { nudgeCopy } from './copy';
import { getPermissionState, openSystemNotificationSettings, requestPermission, type PermissionState } from './plan';

/**
 * Bildirim izni yoksa uygulama içinde dönen hatırlatma.
 *
 * - İzin "sorulabilir" ise doğrudan sistem izin penceresini açar.
 * - İzin engellenmişse sistem ayarlarına götürür (tek çıkış yolu bu).
 * - Her gösterimde farklı bir cümle kullanılır; kullanıcı 3 saat erteleyebilir
 *   veya 7 gün boyunca susturabilir.
 */
export function NotificationNudge() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'tr' ? 'tr' : 'en';
  const session = useSession();
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const segments = useSegments();
  const inSetupFlow = segments[0] === '(auth)' || segments[0] === '(onboarding)';
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled);

  const { nudgeLastShownAt, nudgeCount, nudgeMutedUntil, markNudgeShown, snoozeNudge } = useNotifyStore();

  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<PermissionState | null>(null);

  const evaluate = useCallback(async () => {
    if (Platform.OS === 'web' || !notificationsEnabled || !hasOnboarded || inSetupFlow) return;
    if (Date.now() < nudgeMutedUntil) return;
    if (Date.now() - nudgeLastShownAt < NUDGE_COOLDOWN_MS && nudgeLastShownAt !== 0) return;

    const state = await getPermissionState();
    setPermission(state);
    if (state === 'granted' || state === 'unsupported') return;
    setOpen(true);
    markNudgeShown();
  }, [hasOnboarded, inSetupFlow, markNudgeShown, notificationsEnabled, nudgeLastShownAt, nudgeMutedUntil]);

  useEffect(() => {
    const timer = setTimeout(() => void evaluate(), 9000);
    return () => clearTimeout(timer);
  }, [evaluate]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void evaluate();
    });
    return () => sub.remove();
  }, [evaluate]);

  const copy = nudgeCopy(session.status === 'signed_in' ? 'member' : 'guest', language, nudgeCount);

  const enable = async () => {
    if (permission === 'denied') {
      await openSystemNotificationSettings();
      setOpen(false);
      return;
    }
    const state = await requestPermission();
    setPermission(state);
    if (state === 'granted') {
      setNotificationsEnabled(true);
      setOpen(false);
      return;
    }
    // İzin verilmedi: kullanıcıyı sistem ayarlarına yönlendir.
    await openSystemNotificationSettings();
    setOpen(false);
  };

  return (
    <SketchModal visible={open} onClose={() => setOpen(false)} title={copy.title} seed={613}>
      <View style={styles.head}>
        <SketchBadge
          label={permission === 'denied' ? t('notify.statusBlocked') : t('notify.statusAskable')}
          tone={permission === 'denied' ? 'blush' : 'butter'}
          dot
        />
        <SketchIcon name="bell" size={22} color={design.colors.ink} strokeWidth={1.7} />
      </View>
      <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15, lineHeight: 21, marginTop: 8 }]}>
        {copy.body}
      </Text>
      <View style={{ marginTop: 16, gap: 8 }}>
        <SketchButton
          label={permission === 'denied' ? t('notify.openSystem') : t('notify.allow')}
          icon="bell"
          fullWidth
          onPress={() => void enable()}
        />
        <SketchButton
          label={t('notify.later')}
          variant="ghost"
          fullWidth
          onPress={() => {
            snoozeNudge(NUDGE_SNOOZE_MS);
            setOpen(false);
          }}
        />
        <Text
          onPress={() => {
            snoozeNudge(NUDGE_MUTE_MS);
            setOpen(false);
          }}
          accessibilityRole="button"
          style={[design.type.caption, { color: design.colors.inkSoft, textAlign: 'center', paddingVertical: 4 }]}
        >
          {t('notify.muteWeek')}
        </Text>
      </View>
    </SketchModal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
