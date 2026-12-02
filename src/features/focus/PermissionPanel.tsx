import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton } from '@/components/hand-drawn';
import { useDesign } from '@/design-system/theme';
import {
  getProtectionStatus,
  openAccessibilitySettings,
  openAppDetails,
  requestBackgroundPermission,
  requestUsagePermission,
  restartProtection,
  type ProtectionStatus,
} from '@/features/usage/usageModule';

/**
 * İzin durumları ve her izin için ilgili sistem ayarına giden düğmeler.
 *
 * "Ayarlarda açık" ile "servis gerçekten çalışıyor" ayrı gösterilir: Android'de
 * kilit ve sallama kartını yürüten erişilebilirlik servisi listede açık görünse
 * bile süreç ölmüş olabiliyor. Bu durumda kullanıcıya sessiz kalmak yerine
 * servisi yeniden denemesi ve gerekirse ayarı kapatıp açması söylenir.
 *
 * Durum `null` iken "izin yok" denmez; "kontrol ediliyor" gösterilir.
 */
export function PermissionPanel({ onStatus }: { onStatus?: (status: ProtectionStatus | null) => void }) {
  const design = useDesign();
  const { t } = useTranslation();
  const [status, setStatus] = useState<ProtectionStatus | null>(null);
  const [retrying, setRetrying] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    const next = await getProtectionStatus().catch(() => null);
    if (!mounted.current) return;
    setStatus(next);
    onStatus?.(next);
  }, [onStatus]);

  useEffect(() => {
    mounted.current = true;
    if (Platform.OS !== 'android') return () => { mounted.current = false; };
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    const id = setInterval(() => void refresh(), 3000);
    return () => {
      mounted.current = false;
      clearInterval(id);
      sub.remove();
    };
  }, [refresh]);

  if (Platform.OS !== 'android') return null;

  const row = (
    key: string,
    title: string,
    hint: string,
    ok: boolean | null,
    action: React.ReactNode,
    tone?: 'warn',
  ) => (
    <View key={key} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[design.type.label, { color: design.colors.ink, flex: 1 }]}>{title}</Text>
        {ok === null ? (
          <SketchBadge label={t('perm.checking')} tone="plain" />
        ) : ok ? (
          <SketchBadge label={t('perm.granted')} tone="mint" />
        ) : (
          action
        )}
      </View>
      {ok === false || tone === 'warn' ? (
        <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{hint}</Text>
      ) : null}
    </View>
  );

  const serviceEnabled = status?.accessibilityEnabled ?? null;
  const serviceRunning = status ? status.serviceRunning : null;
  const heartbeatAge =
    status && status.heartbeatAgeMs >= 0 ? Math.round(status.heartbeatAgeMs / 1000) : null;

  const retry = async () => {
    setRetrying(true);
    try {
      await restartProtection();
      await refresh();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={{ marginTop: 12, gap: 10 }}>
      {row(
        'usage',
        t('perm.usage'),
        t('perm.usageHint'),
        status ? status.usageAccess : null,
        <SketchButton label={t('perm.grant')} size="sm" variant="outline" onPress={() => void requestUsagePermission()} />,
      )}

      {/* Kilit servisi: ayarda açık mı ve gerçekten çalışıyor mu? */}
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[design.type.label, { color: design.colors.ink, flex: 1 }]}>{t('perm.service')}</Text>
          {serviceEnabled === null ? (
            <SketchBadge label={t('perm.checking')} tone="plain" />
          ) : !serviceEnabled ? (
            <SketchButton label={t('perm.grant')} size="sm" variant="outline" onPress={() => void openAccessibilitySettings()} />
          ) : serviceRunning ? (
            <SketchBadge label={t('perm.serviceRunning')} tone="mint" />
          ) : (
            <SketchBadge label={t('perm.serviceStopped')} tone="butter" />
          )}
        </View>

        {serviceEnabled === false ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('perm.accessibilityHint')}</Text>
        ) : null}

        {serviceEnabled && !serviceRunning ? (
          <View style={{ gap: 6 }}>
            <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('perm.serviceStoppedHint')}</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <SketchButton label={t('perm.retry')} size="sm" variant="outline" loading={retrying} onPress={() => void retry()} />
              <SketchButton label={t('perm.openSettings')} size="sm" variant="ghost" onPress={() => void openAccessibilitySettings()} />
            </View>
          </View>
        ) : null}

        {serviceRunning && heartbeatAge !== null ? (
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft }]}>
            {t('perm.liveSignal', { sec: heartbeatAge })}
          </Text>
        ) : null}
      </View>

      {row(
        'bg',
        t('perm.background'),
        t('perm.backgroundHint'),
        status ? status.batteryUnrestricted : null,
        <SketchButton label={t('perm.grant')} size="sm" variant="outline" onPress={() => void requestBackgroundPermission()} />,
      )}

      {status && !status.notificationsAllowed
        ? row(
            'notif',
            t('perm.notifications'),
            t('perm.notificationsHint'),
            false,
            <SketchButton label={t('perm.openSettings')} size="sm" variant="ghost" onPress={() => void openAppDetails()} />,
          )
        : null}

      {serviceEnabled === false ? (
        <View style={{ gap: 4 }}>
          <SketchButton label={t('perm.restricted')} size="sm" variant="ghost" onPress={() => void openAppDetails()} />
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft }]}>{t('perm.restrictedHint')}</Text>
        </View>
      ) : null}
    </View>
  );
}
