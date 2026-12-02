import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchButton, SketchCard, SketchCheckbox, SketchInput } from '@/components/hand-drawn';
import { AppIcon } from '@/components/hand-drawn/AppIcon';
import { useDesign } from '@/design-system/theme';
import {
  getFocusLockStatus,
  getInstalledApps,
  requestBlockingPermission,
  startFocusBlock,
  stopFocusBlock,
  type FocusLockStatus,
} from '@/features/usage/usageModule';

type InstalledApp = { appIdentifier: string; displayName: string; iconUri?: string | null };

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Uygulama kilidi: kullanıcı hangi uygulamaların kilitleneceğini seçer ve süreyi
 * dakika olarak elle yazar. Kilit native tarafta saklanır; uygulama kapansa bile
 * sürer ve sallama kartında kalan süre görünür.
 */
export function AppLockCard() {
  const design = useDesign();
  const { t } = useTranslation();
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [minutesText, setMinutesText] = useState('30');
  const [status, setStatus] = useState<FocusLockStatus | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const next = await getFocusLockStatus().catch(() => null);
    setStatus(next);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void getInstalledApps()
      .then(setApps)
      .catch(() => setApps([]));
    void refresh();
  }, [refresh]);

  const active = Boolean(status?.active) && (status?.endEpochMs ?? 0) > now;

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);

  // Süre dolunca durumu tazele.
  useEffect(() => {
    if (status?.active && status.endEpochMs > 0 && status.endEpochMs <= now) void refresh();
  }, [now, status, refresh]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? apps.filter((a) => a.displayName.toLowerCase().includes(q)) : apps;
    return list.slice(0, 60);
  }, [apps, query]);

  const nameOf = useCallback(
    (id: string) => apps.find((a) => a.appIdentifier === id)?.displayName ?? id,
    [apps],
  );

  if (Platform.OS !== 'android') return null;

  const minutes = Math.floor(Number(minutesText.replace(',', '.')));
  const minutesValid = Number.isFinite(minutes) && minutes >= 1 && minutes <= 24 * 60;

  const apply = async () => {
    if (selected.length === 0 || !minutesValid) return;
    setBusy(true);
    setMessage(null);
    try {
      const enforced = await startFocusBlock(selected, minutes * 60);
      await refresh();
      setNow(Date.now());
      setMessage(enforced ? t('lock.applied') : t('lock.needsAccessibility'));
    } catch {
      setMessage(t('lock.failed'));
    } finally {
      setBusy(false);
    }
  };

  const release = async () => {
    setBusy(true);
    try {
      await stopFocusBlock();
      await refresh();
      setMessage(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SketchCard tone="plain" seed={211} padding={14} style={{ marginTop: 14 }}>
      <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20 }]}>{t('lock.title')}</Text>
      <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>{t('lock.hint')}</Text>

      {active && status ? (
        <View style={{ marginTop: 12, gap: 6 }}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('lock.activeTitle')}</Text>
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 34 }]}>
            {formatClock((status.endEpochMs - now) / 1000)}
          </Text>
          <Text style={[design.type.body, { color: design.colors.ink }]}>
            {status.apps.map(nameOf).join(', ')}
          </Text>
          <SketchButton label={t('lock.release')} variant="danger" icon="unlock" loading={busy} onPress={release} />
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          <SketchInput
            placeholder={t('lock.search')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            seed={13}
          />
          <ScrollView style={styles.list} nestedScrollEnabled showsVerticalScrollIndicator>
            {filtered.length === 0 ? (
              <Text style={[design.type.caption, { color: design.colors.inkSoft, padding: 8 }]}>
                {apps.length === 0 ? t('lock.noApps') : t('lock.noMatch')}
              </Text>
            ) : null}
            {filtered.map((app) => (
              <View key={app.appIdentifier} style={styles.row}>
                <AppIcon
                  appIdentifier={app.appIdentifier}
                  displayName={app.displayName}
                  iconUri={app.iconUri ?? undefined}
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <SketchCheckbox
                    checked={selected.includes(app.appIdentifier)}
                    onChange={(next) =>
                      setSelected((prev) =>
                        next ? [...prev, app.appIdentifier] : prev.filter((id) => id !== app.appIdentifier),
                      )
                    }
                    label={app.displayName}
                    seed={app.displayName.length * 7}
                  />
                </View>
              </View>
            ))}
          </ScrollView>

          <SketchInput
            label={t('lock.minutes')}
            value={minutesText}
            onChangeText={(v) => setMinutesText(v.replace(/[^0-9]/g, '').slice(0, 4))}
            keyboardType="number-pad"
            hint={t('lock.minutesHint')}
            error={minutesText.length > 0 && !minutesValid ? t('lock.minutesError') : null}
            seed={17}
          />

          <SketchButton
            label={t('lock.set', { count: selected.length })}
            icon="lock"
            size="lg"
            fullWidth
            loading={busy}
            disabled={selected.length === 0 || !minutesValid}
            onPress={apply}
            style={{ marginTop: 10 }}
          />
        </View>
      )}

      {status && !status.accessibilityEnabled ? (
        <View style={{ marginTop: 12, gap: 6 }}>
          <Text style={[design.type.captionItalic, { color: design.colors.warning }]}>{t('lock.needsAccessibility')}</Text>
          <SketchButton
            label={t('lock.openAccessibility')}
            variant="outline"
            size="sm"
            icon="shield"
            onPress={() => void requestBlockingPermission()}
          />
        </View>
      ) : null}

      {message ? (
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>{message}</Text>
      ) : null}
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 300, marginVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
});
