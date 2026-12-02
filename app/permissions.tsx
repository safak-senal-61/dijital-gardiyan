import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Illustration, SketchBadge, SketchButton, SketchCard, SketchIcon, type SketchIconName } from '@/components/hand-drawn';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { requestPushPermission } from '@/features/notifications/push';
import { getBlockingPermissionStatus, getPermissionStatus, requestBackgroundPermission, requestBlockingPermission, requestUsagePermission } from '@/features/usage/usageModule';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

export default function PermissionsScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const setOnboarded = useSettingsStore((s) => s.setOnboarded);
  const [busy, setBusy] = useState(false);

  // `null` = henüz bilinmiyor. İzin yokmuş gibi gösterip sonradan "Verildi"ye
  // dönmek yerine kısa bir "kontrol ediliyor" durumu gösterilir.
  const [usageGranted, setUsageGranted] = useState<boolean | null>(null);
  const [blockingGranted, setBlockingGranted] = useState<boolean | null>(null);

  const finish = () => {
    setOnboarded(true);
    router.replace('/home');
  };

  const refreshStatus = async () => {
    const usage = await getPermissionStatus().catch(() => 'unavailable' as const);
    const blocking =
      Platform.OS === 'android'
        ? await getBlockingPermissionStatus().catch(() => 'unavailable' as const)
        : 'unavailable' as const;
    setUsageGranted(usage === 'granted');
    setBlockingGranted(blocking === 'granted');
    if (usage === 'granted' && Platform.OS === 'android') {
      // İzin ayarlardan verildi: doğrudan ana ekrana geç.
      finish();
    }
  };

  // İzin zaten verilmişse bu ekranı hiç gösterme; ayarlardan dönünce de durumu tazele.
  useEffect(() => {
    void (async () => {
      const usage = await getPermissionStatus().catch(() => 'unavailable' as const);
      const blocking =
        Platform.OS === 'android'
          ? await getBlockingPermissionStatus().catch(() => 'unavailable' as const)
          : 'unavailable' as const;
      setUsageGranted(usage === 'granted');
      setBlockingGranted(blocking === 'granted');
      if (usage === 'granted' && useSettingsStore.getState().hasOnboarded) router.replace('/home');
    })();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshStatus();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const request = async () => {
    setBusy(true);
    try {
      if (Platform.OS === 'android') {
        // Sistem ayarları açılır; kullanıcı izni verip dönünce ekran kendiliğinden ilerler.
        await requestPushPermission();
        await requestUsagePermission();
      } else {
        await getPermissionStatus();
        await requestPushPermission();
        finish();
      }
    } finally {
      setBusy(false);
    }
  };

  const points: { icon: SketchIconName; title: string; text: string; tone: 'mint' | 'butter' | 'lavender' }[] = [
    { icon: 'shield', title: t('onboarding.perm1Title'), text: t('onboarding.perm1Body'), tone: 'mint' },
    { icon: 'lock', title: t('onboarding.perm2Title'), text: t('onboarding.perm2Body'), tone: 'butter' },
    { icon: 'gear', title: t('onboarding.perm3Title'), text: t('onboarding.perm3Body'), tone: 'lavender' },
  ];

  return (
    <Screen contentStyle={{ paddingHorizontal: 20 }}>
      <View style={styles.head}>
        <Illustration name="state-shield" size={132} />
        <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36, textAlign: 'center', marginTop: 10 }]}>
          {t('onboarding.permissionTitle')}
        </Text>
        <SketchBadge label={Platform.OS === 'ios' ? 'iOS · Screen Time' : 'Android · Usage Access'} tone="sky" icon="apps" />
      </View>

      <Text style={[design.type.body, { color: design.colors.inkSoft, textAlign: 'center', marginTop: 10 }]}>
        {t('onboarding.permissionBody')}
      </Text>

      <SectionTitle underline={false}>{t('onboarding.permissionWhy')}</SectionTitle>
      <View style={{ gap: 10 }}>
        {points.map((point, index) => (
          <SketchCard key={point.title} tone={point.tone} padding={13} seed={60 + index * 7} rotate={index % 2 ? 0.5 : -0.5}>
            <View style={styles.pointRow}>
              <View style={[styles.pointIcon, { backgroundColor: design.colors.card }]}>
                <SketchIcon name={point.icon} size={20} color={design.colors.ink} strokeWidth={1.7} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 16 }]}>{point.title}</Text>
                <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{point.text}</Text>
              </View>
            </View>
          </SketchCard>
        ))}
      </View>

      <Text style={[design.type.captionItalic, styles.note, { color: design.colors.inkSoft }]}>
        {t('onboarding.permissionNote')}
      </Text>

      <View style={{ marginTop: 18, gap: 8 }}>
        {usageGranted === null ? (
          <SketchButton label={t('common.loading')} onPress={() => {}} loading size="lg" fullWidth icon="shield" />
        ) : usageGranted ? (
          <SketchButton label={t('common.continue')} onPress={finish} size="lg" fullWidth icon="shield" />
        ) : (
          <SketchButton
            label={Platform.OS === 'ios' ? t('onboarding.openScreenTime') : t('onboarding.openUsageAccess')}
            onPress={request}
            loading={busy}
            size="lg"
            fullWidth
            icon="lock"
          />
        )}
        {Platform.OS === 'android' && blockingGranted === false ? (
          <SketchButton
            label="Uygulama Kilidi İzni (Erişilebilirlik)"
            variant="outline"
            size="lg"
            fullWidth
            icon="shield"
            onPress={() => void requestBlockingPermission()}
          />
        ) : null}
        {Platform.OS === 'android' ? (
          <SketchButton label="Arka planda çalışma izni" variant="outline" size="lg" fullWidth icon="gear" onPress={() => void requestBackgroundPermission()} />
        ) : null}
        {usageGranted === true ? null : <SketchButton label={t('onboarding.allowLater')} variant="ghost" onPress={finish} />}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginTop: 10, gap: 4 },
  mark: { width: 84, height: 84, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  pointRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  pointIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  note: { textAlign: 'center', marginTop: 14 },
});
