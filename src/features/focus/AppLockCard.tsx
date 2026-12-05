import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { SketchButton, SketchCard, SketchCheckbox, SketchInput } from '@/components/hand-drawn';
import { AppIcon } from '@/components/hand-drawn/AppIcon';
import { useDesign } from '@/design-system/theme';
import { PermissionPanel } from '@/features/focus/PermissionPanel';
import {
  getFocusLockStatus,
  getInstalledApps,
  getUseCycles,
  hasParentPin,
  setParentPin,
  startFocusBlock,
  openAccessibilitySettings,
  requestUsagePermission,
  restartProtection,
  startUseCycle,
  stopFocusBlock,
  stopUseCycle,
  verifyParentPin,
  type FocusLockStatus,
  type ProtectionStatus,
  type UseCycle,
} from '@/features/usage/usageModule';

const PRESETS = [15, 30, 45, 60, 90, 120] as const;

type PinAction = { kind: 'release' } | { kind: 'cycle'; pkg: string | null } | { kind: 'removePin' };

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
  const [messageTone, setMessageTone] = useState<'info' | 'warn' | 'ok'>('info');
  const [mode, setMode] = useState<'now' | 'cycle'>('now');
  const [useText, setUseText] = useState('60');
  const [lockText, setLockText] = useState('60');
  const [cycles, setCycles] = useState<UseCycle[]>([]);
  const [pinSet, setPinSet] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [pinPrompt, setPinPrompt] = useState<PinAction | null>(null);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [protection, setProtection] = useState<ProtectionStatus | null>(null);
  const [focused, setFocused] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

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
    void hasParentPin().then(setPinSet);
  }, [refresh]);

  const refreshCycles = useCallback(async () => {
    setCycles(await getUseCycles().catch(() => []));
  }, []);

  // Sekme görünür değilken yoklama durur: arka planda 2 saniyede bir yerel
  // modül çağırmak gereksiz pil/IO harcamasıydı.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setAppActive(next === 'active'));
    return () => sub.remove();
  }, []);

  const live = focused && appActive;

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void refreshCycles();
    if (!live) return;
    const id = setInterval(() => void refreshCycles(), 2000);
    return () => clearInterval(id);
  }, [live, refreshCycles]);

  const active = Boolean(status?.active) && (status?.endEpochMs ?? 0) > now;

  // Sayaç her zaman işler: döngü kilitliyken kalan kilit süresi ancak böyle
  // görünür. Önceden bu saat yalnızca odak kilidi açıkken dönüyordu ve döngü
  // kartında kilit süresi hiç görünmüyordu.
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);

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
    (id: string) => {
      const idx = status?.apps.indexOf(id) ?? -1;
      return (
        apps.find((a) => a.appIdentifier === id)?.displayName ??
        (idx >= 0 ? status?.appNames?.[idx] : undefined) ??
        id.split('.').pop() ??
        id
      );
    },
    [apps, status],
  );

  if (Platform.OS !== 'android') return null;

  const minutes = Math.floor(Number(minutesText.replace(',', '.')));
  const minutesValid = Number.isFinite(minutes) && minutes >= 1 && minutes <= 24 * 60;

  const toNum = (v: string) => Math.floor(Number(v.replace(',', '.')));
  const useMin = toNum(useText);
  const lockMin = toNum(lockText);
  const useValid = Number.isFinite(useMin) && useMin >= 1 && useMin <= 1440;
  const lockValid = Number.isFinite(lockMin) && lockMin >= 1 && lockMin <= 1440;

  const apply = async () => {
    if (selected.length === 0 || !minutesValid) return;
    setBusy(true);
    setMessage(null);
    try {
      const enforced = await startFocusBlock(selected, minutes * 60);
      await refresh();
      setNow(Date.now());
      if (enforced) {
        setMessageTone('ok');
        setMessage(t('lock.applied'));
      } else {
        setMessageTone('warn');
        setMessage(protection?.accessibilityEnabled ? t('perm.serviceStoppedHint') : t('lock.needsAccessibility'));
      }
    } catch {
      setMessage(t('lock.failed'));
    } finally {
      setBusy(false);
    }
  };

  const applyCycle = async () => {
    if (selected.length === 0 || !useValid || !lockValid) return;
    setBusy(true);
    setMessage(null);
    try {
      // Döngü her durumda kaydedilir; sonuç yalnızca kilit ekranının
      // gösterilip gösterilemeyeceğini söyler. Eski sürüm "false" dönünce
      // kullanıcıya "başlamadı" deniyordu; oysa sayaç çalışıyordu.
      const result = await startUseCycle(selected, useMin * 60, lockMin * 60);
      await refreshCycles();
      await refresh();
      setNow(Date.now());
      if (result === 'ok') {
        setMessageTone('ok');
        setMessage(t('lock.cycleApplied'));
        setSelected([]);
      } else if (result === 'service_stopped') {
        setMessageTone('warn');
        setMessage(t('lock.cycleServiceStopped'));
      } else if (result === 'no_accessibility') {
        setMessageTone('warn');
        setMessage(t('lock.needsAccessibility'));
        void openAccessibilitySettings();
      } else {
        setMessageTone('warn');
        setMessage(t('lock.failed'));
      }
    } catch {
      setMessageTone('warn');
      setMessage(t('lock.failed'));
    } finally {
      setBusy(false);
    }
  };

  const retryService = async () => {
    setBusy(true);
    try {
      await restartProtection();
      await refresh();
      void openAccessibilitySettings();
    } finally {
      setBusy(false);
    }
  };

  const stopAllCycles = async () => {
    setBusy(true);
    try {
      await stopUseCycle(null);
      await refreshCycles();
      setMessage(null);
    } finally {
      setBusy(false);
    }
  };

  const doRelease = async () => {
    setBusy(true);
    try {
      await stopFocusBlock();
      await refresh();
      setMessage(null);
    } finally {
      setBusy(false);
    }
  };

  const doAction = async (action: PinAction) => {
    if (action.kind === 'release') await doRelease();
    else if (action.kind === 'cycle') {
      await stopUseCycle(action.pkg);
      await refreshCycles();
    } else {
      await setParentPin('');
      setPinSet(false);
    }
  };

  // Şifre varsa kaldırma işlemleri önce şifre sorar.
  const guarded = async (action: PinAction) => {
    if (!pinSet) return doAction(action);
    setPinEntry('');
    setPinError(null);
    setPinPrompt(action);
  };

  const confirmPin = async () => {
    if (!pinPrompt) return;
    if (await verifyParentPin(pinEntry)) {
      const action = pinPrompt;
      setPinPrompt(null);
      setPinEntry('');
      await doAction(action);
    } else {
      setPinError(t('lock.pinWrong'));
    }
  };

  const savePin = async () => {
    if (!/^[0-9]{4,8}$/.test(newPin)) {
      setPinError(t('lock.pinInvalid'));
      return;
    }
    await setParentPin(newPin);
    setNewPin('');
    setPinError(null);
    setPinSet(true);
  };

  const presetRow = (onPick: (m: number) => void) => (
    <View style={styles.presets}>
      {PRESETS.map((m) => (
        <View key={m} style={styles.presetCell}>
          <SketchButton
            label={m >= 60 && m % 60 === 0 ? `${m / 60} sa` : `${m} dk`}
            size="sm"
            variant="outline"
            fullWidth
            onPress={() => onPick(m)}
          />
        </View>
      ))}
    </View>
  );

  return (
    <SketchCard tone="plain" seed={211} padding={14} style={{ marginTop: 14 }}>
      <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20 }]}>{t('lock.title')}</Text>
      <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>{t('lock.hint')}</Text>

      {cycles.length > 0 ? (
        <View style={[styles.cycleBanner, { backgroundColor: design.colors.mint }]}>
          <Text style={[design.type.label, { color: design.colors.ink }]}>
            {t('lock.cycleRunning', { count: cycles.length })}
          </Text>
          <View style={{ gap: 6 }}>
            {cycles.map((c) => {
              const lockedLeft = c.lockedUntilMs > 0 ? Math.max(0, (c.lockedUntilMs - now) / 1000) : 0;
              const left = Math.max(0, c.useSeconds - c.usedSeconds);
              return (
                <View key={c.appIdentifier} style={{ gap: 1 }}>
                  <Text style={[design.type.bodyStrong, { color: design.colors.ink }]} numberOfLines={1}>
                    {c.displayName}
                  </Text>
                  <Text style={[design.type.caption, { color: design.colors.ink }]}>
                    {lockedLeft > 0
                      ? t('lock.cycleLocked', { time: formatClock(lockedLeft) })
                      : t('lock.cycleUsing', { time: formatClock(left), lock: Math.round(c.lockSeconds / 60) })}
                  </Text>
                  <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                    {t('lock.cycleProgress', {
                      used: formatClock(c.usedSeconds),
                      total: formatClock(c.useSeconds),
                    })}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('lock.cycleNextHint')}</Text>
          <SketchButton
            label={t('lock.stopAll')}
            size="sm"
            variant="outline"
            loading={busy}
            fullWidth
            onPress={() => void stopAllCycles()}
          />
        </View>
      ) : null}

      {active && status ? (
        <View style={{ marginTop: 12, gap: 6 }}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('lock.activeTitle')}</Text>
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 34 }]}>
            {formatClock((status.endEpochMs - now) / 1000)}
          </Text>
          <Text style={[design.type.body, { color: design.colors.ink }]}>
            {status.apps.map(nameOf).join(', ')}
          </Text>
          <SketchButton label={t('lock.release')} variant="danger" icon="unlock" loading={busy} onPress={() => void guarded({ kind: 'release' })} />
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          <View style={styles.presets}>
            <SketchButton label={t('lock.modeNow')} size="sm" variant={mode === 'now' ? 'primary' : 'outline'} onPress={() => setMode('now')} />
            <SketchButton label={t('lock.modeCycle')} size="sm" variant={mode === 'cycle' ? 'primary' : 'outline'} onPress={() => setMode('cycle')} />
          </View>
          <SketchInput
            placeholder={t('lock.search')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            seed={13}
          />
          <ScrollView style={styles.list} nestedScrollEnabled showsVerticalScrollIndicator>
            {filtered.length === 0 ? (
              <View style={{ padding: 8, gap: 8 }}>
                <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                  {apps.length === 0 ? t('lock.noApps') : t('lock.noMatch')}
                </Text>
                {apps.length === 0 ? (
                  <SketchButton
                    label={t('lock.grantUsage')}
                    size="sm"
                    variant="outline"
                    icon="apps"
                    onPress={() => void requestUsagePermission()}
                  />
                ) : null}
              </View>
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

          {mode === 'now' ? (
            <>
              <SketchInput
                label={t('lock.minutes')}
                value={minutesText}
                onChangeText={(v) => setMinutesText(v.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                hint={t('lock.minutesHint')}
                error={minutesText.length > 0 && !minutesValid ? t('lock.minutesError') : null}
                seed={17}
              />
              {presetRow((m) => setMinutesText(String(m)))}
              {selected.length === 0 ? (
                <Text style={[design.type.captionItalic, { color: design.colors.warning, marginBottom: 6 }]}>
                  {t('lock.selectFirst')}
                </Text>
              ) : null}
              {protection && protection.accessibilityEnabled && !protection.serviceRunning ? (
                <View style={{ marginBottom: 8, gap: 6 }}>
                  <Text style={[design.type.captionItalic, { color: design.colors.warning }]}>
                    {t('perm.serviceStoppedHint')}
                  </Text>
                  <SketchButton
                    label={t('perm.retry')}
                    size="sm"
                    variant="outline"
                    loading={busy}
                    onPress={() => void retryService()}
                  />
                </View>
              ) : null}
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
            </>
          ) : (
            <>
              <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('lock.cycleHint')}</Text>
              <SketchInput
                label={t('lock.useMinutes')}
                value={useText}
                onChangeText={(v) => setUseText(v.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                error={useText.length > 0 && !useValid ? t('lock.minutesError') : null}
                seed={19}
              />
              {presetRow((m) => setUseText(String(m)))}
              <SketchInput
                label={t('lock.lockMinutes')}
                value={lockText}
                onChangeText={(v) => setLockText(v.replace(/[^0-9]/g, '').slice(0, 4))}
                keyboardType="number-pad"
                error={lockText.length > 0 && !lockValid ? t('lock.minutesError') : null}
                seed={23}
              />
              {presetRow((m) => setLockText(String(m)))}
              {selected.length === 0 ? (
                <Text style={[design.type.captionItalic, { color: design.colors.warning, marginBottom: 6 }]}>
                  {t('lock.selectFirst')}
                </Text>
              ) : null}
              {protection && protection.accessibilityEnabled && !protection.serviceRunning ? (
                <View style={{ marginBottom: 8, gap: 6 }}>
                  <Text style={[design.type.captionItalic, { color: design.colors.warning }]}>
                    {t('perm.serviceStoppedHint')}
                  </Text>
                  <SketchButton
                    label={t('perm.retry')}
                    size="sm"
                    variant="outline"
                    loading={busy}
                    onPress={() => void retryService()}
                  />
                </View>
              ) : null}
              <SketchButton
                label={t('lock.setCycle', { count: selected.length })}
                icon="lock"
                size="lg"
                fullWidth
                loading={busy}
                disabled={selected.length === 0 || !useValid || !lockValid}
                onPress={applyCycle}
                style={{ marginTop: 10 }}
              />
            </>
          )}
        </View>
      )}

      {cycles.length > 0 ? (
        <View style={{ marginTop: 14, gap: 8 }}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('lock.cyclesTitle')}</Text>
          {cycles.map((c) => {
            const left = Math.max(0, c.useSeconds - c.usedSeconds);
            const lockedLeft = c.lockedUntilMs > 0 ? (c.lockedUntilMs - now) / 1000 : 0;
            return (
              <View key={c.appIdentifier} style={styles.row}>
                <AppIcon appIdentifier={c.appIdentifier} displayName={c.displayName} size={32} />
                <View style={{ flex: 1 }}>
                  <Text style={[design.type.body, { color: design.colors.ink }]}>{c.displayName}</Text>
                  <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                    {lockedLeft > 0
                      ? t('lock.cycleLocked', { time: formatClock(lockedLeft) })
                      : t('lock.cycleUsing', { time: formatClock(left), lock: Math.round(c.lockSeconds / 60) })}

                  </Text>
                </View>
                <SketchButton label={t('lock.remove')} size="sm" variant="ghost" onPress={() => void guarded({ kind: 'cycle', pkg: c.appIdentifier })} />
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ marginTop: 14, gap: 6 }}>
        <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('lock.pinTitle')}</Text>
        <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('lock.pinHint')}</Text>
        {pinSet ? (
          <>
            <Text style={[design.type.captionItalic, { color: design.colors.ink }]}>{t('lock.pinSaved')}</Text>
            <SketchButton label={t('lock.pinRemove')} size="sm" variant="outline" onPress={() => void guarded({ kind: 'removePin' })} />
          </>
        ) : (
          <>
            <SketchInput
              placeholder={t('lock.pinNew')}
              value={newPin}
              onChangeText={(v) => setNewPin(v.replace(/[^0-9]/g, '').slice(0, 8))}
              keyboardType="number-pad"
              secureTextEntry
              seed={29}
            />
            <SketchButton label={t('lock.pinSet')} size="sm" variant="outline" onPress={() => void savePin()} />
          </>
        )}
        {pinPrompt ? (
          <View style={{ gap: 6 }}>
            <SketchInput
              placeholder={t('lock.pinCurrent')}
              value={pinEntry}
              onChangeText={(v) => setPinEntry(v.replace(/[^0-9]/g, '').slice(0, 8))}
              keyboardType="number-pad"
              secureTextEntry
              seed={31}
            />
            <SketchButton label={t('lock.pinConfirm')} size="sm" onPress={() => void confirmPin()} />
          </View>
        ) : null}
        {pinError ? <Text style={[design.type.captionItalic, { color: design.colors.warning }]}>{pinError}</Text> : null}
      </View>

      <PermissionPanel onStatus={setProtection} />

      {message ? (
        <Text
          style={[
            design.type.captionItalic,
            {
              color:
                messageTone === 'ok'
                  ? design.colors.success
                  : messageTone === 'warn'
                    ? design.colors.warning
                    : design.colors.inkSoft,
              marginTop: 8,
            },
          ]}
        >
          {message}
        </Text>
      ) : null}
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 300, marginVertical: 8 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  presetCell: { width: '31%', minWidth: 92, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  cycleBanner: {
    gap: 10,
    marginTop: 10,
    padding: 14,
    borderRadius: 16,
  },
});
