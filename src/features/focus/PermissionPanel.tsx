import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton } from '@/components/hand-drawn';
import { useDesign } from '@/design-system/theme';
import {
  getBackgroundStatus,
  getBlockingPermissionStatus,
  getPermissionStatus,
  openAppDetails,
  requestBackgroundPermission,
  requestBlockingPermission,
  requestUsagePermission,
} from '@/features/usage/usageModule';

type Row = { key: string; title: string; hint: string; granted: boolean; onGrant: () => void };

/**
 * İzin durumları ve her izin için ilgili sistem ayarına giden düğmeler.
 * Verilmiş izinler "Verildi" rozetiyle görünür; ayarlardan dönünce otomatik tazelenir.
 */
export function PermissionPanel() {
  const design = useDesign();
  const { t } = useTranslation();
  const [usage, setUsage] = useState(false);
  const [access, setAccess] = useState(false);
  const [bg, setBg] = useState(false);

  const refresh = useCallback(async () => {
    setUsage((await getPermissionStatus()) === 'granted');
    setAccess((await getBlockingPermissionStatus()) === 'granted');
    setBg((await getBackgroundStatus()) === 'granted');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  if (Platform.OS !== 'android') return null;

  const rows: Row[] = [
    { key: 'usage', title: t('perm.usage'), hint: t('perm.usageHint'), granted: usage, onGrant: () => void requestUsagePermission() },
    { key: 'access', title: t('perm.accessibility'), hint: t('perm.accessibilityHint'), granted: access, onGrant: () => void requestBlockingPermission() },
    { key: 'bg', title: t('perm.background'), hint: t('perm.backgroundHint'), granted: bg, onGrant: () => void requestBackgroundPermission() },
  ];
  if (rows.every((r) => r.granted)) return null;

  return (
    <View style={{ marginTop: 12, gap: 10 }}>
      {rows.map((r) => (
        <View key={r.key} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[design.type.label, { color: design.colors.ink, flex: 1 }]}>{r.title}</Text>
            {r.granted ? (
              <SketchBadge label={t('perm.granted')} tone="mint" />
            ) : (
              <SketchButton label={t('perm.grant')} size="sm" variant="outline" onPress={r.onGrant} />
            )}
          </View>
          {r.granted ? null : (
            <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{r.hint}</Text>
          )}
        </View>
      ))}
      {!access ? (
        <View style={{ gap: 4 }}>
          <SketchButton label={t('perm.restricted')} size="sm" variant="ghost" onPress={() => void openAppDetails()} />
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft }]}>{t('perm.restrictedHint')}</Text>
        </View>
      ) : null}
    </View>
  );
}
