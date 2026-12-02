import React, { useCallback, useEffect, useRef, useState } from 'react';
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

type Row = { key: string; title: string; hint: string; granted: boolean | null; onGrant: () => void };

/**
 * İzin durumları ve her izin için ilgili sistem ayarına giden düğmeler.
 *
 * Durum `null` iken "izin yok" denmez; "kontrol ediliyor" gösterilir. Böylece
 * ekran açılırken izinler bir an "İzin Ver", sonra "Verildi" diye zıplamıyor.
 * Ayarlardan dönüşte (AppState) ve panel açıkken kısa aralıklarla tazelenir.
 */
export function PermissionPanel() {
  const design = useDesign();
  const { t } = useTranslation();
  const [usage, setUsage] = useState<boolean | null>(null);
  const [access, setAccess] = useState<boolean | null>(null);
  const [bg, setBg] = useState<boolean | null>(null);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    const next = await Promise.all([
      getPermissionStatus().catch(() => 'unavailable' as const),
      getBlockingPermissionStatus().catch(() => 'unavailable' as const),
      getBackgroundStatus().catch(() => 'unavailable' as const),
    ]);
    if (!mounted.current) return;
    setUsage(next[0] === 'granted');
    setAccess(next[1] === 'granted');
    setBg(next[2] === 'granted');
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (Platform.OS !== 'android') return () => { mounted.current = false; };
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    // Ayarlar ekranı açıkken izin verilip geri dönülmezse bile durum kendini toparlar.
    const id = setInterval(() => void refresh(), 4000);
    return () => {
      mounted.current = false;
      clearInterval(id);
      sub.remove();
    };
  }, [refresh]);

  if (Platform.OS !== 'android') return null;

  const rows: Row[] = [
    { key: 'usage', title: t('perm.usage'), hint: t('perm.usageHint'), granted: usage, onGrant: () => void requestUsagePermission() },
    { key: 'access', title: t('perm.accessibility'), hint: t('perm.accessibilityHint'), granted: access, onGrant: () => void requestBlockingPermission() },
    { key: 'bg', title: t('perm.background'), hint: t('perm.backgroundHint'), granted: bg, onGrant: () => void requestBackgroundPermission() },
  ];
  if (rows.every((r) => r.granted === true)) return null;

  return (
    <View style={{ marginTop: 12, gap: 10 }}>
      {rows.map((r) => (
        <View key={r.key} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[design.type.label, { color: design.colors.ink, flex: 1 }]}>{r.title}</Text>
            {r.granted === null ? (
              <SketchBadge label={t('perm.checking')} tone="plain" />
            ) : r.granted ? (
              <SketchBadge label={t('perm.granted')} tone="mint" />
            ) : (
              <SketchButton label={t('perm.grant')} size="sm" variant="outline" onPress={r.onGrant} />
            )}
          </View>
          {r.granted === false ? (
            <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{r.hint}</Text>
          ) : null}
        </View>
      ))}
      {access === false ? (
        <View style={{ gap: 4 }}>
          <SketchButton label={t('perm.restricted')} size="sm" variant="ghost" onPress={() => void openAppDetails()} />
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft }]}>{t('perm.restrictedHint')}</Text>
        </View>
      ) : null}
    </View>
  );
}
