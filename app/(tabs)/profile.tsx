import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  Illustration,
  SketchBadge,
  SketchButton,
  SketchCard,
  SketchDivider,
  SketchIcon,
  SketchModal,
  SketchProgressBar,
  SketchSwitch,
} from '@/components/hand-drawn';
import { ListRow } from '@/components/layout/Bits';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { useUsageSync } from '@/features/cloud/useUsageSync';
import { goToSignIn, useRequireAuth } from '@/features/auth/useRequireAuth';
import { clearApiSession, useSession } from '@/features/cloud/useSession';
import { useFocusStore } from '@/features/focus/useFocusStore';
import { useXp } from '@/features/gamification/useXp';
import { useEntitlement } from '@/features/premium/useEntitlement';
import { getProtectionStatus, openAccessibilitySettings, type ProtectionStatus } from '@/features/usage/usageModule';
import { useUsage } from '@/features/usage/useUsage';
import { api, isApiConfigured } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { formatDuration } from '@/lib/format';
import { useLimitsStore } from '@/features/limits/useLimitsStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { haptic } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';

export default function ProfileScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    dailyGoalSeconds,
    logoLookup,
    setLogoLookup,
    shakePeekEnabled,
    setShakePeekEnabled,
    motion,
    setMotion,
    haptics,
    setHaptics,
  } = useSettingsStore();
  const focus = useFocusStore();
  const limits = useLimitsStore((s) => s.limits);
  const usage = useUsage();
  const session = useSession();
  const xp = useXp();
  const entitlement = useEntitlement();
  const cloudSync = useUsageSync(usage.week);
  const { signedIn } = useRequireAuth();

  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteState, setDeleteState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [protection, setProtection] = useState<ProtectionStatus | null>(null);

  const refreshProtection = useCallback(() => {
    if (Platform.OS !== 'android') return;
    void getProtectionStatus().then(setProtection).catch(() => setProtection(null));
  }, []);

  // Sallama kartı ayarı yalnızca kilit servisi çalışırken işe yarar.
  useEffect(() => {
    refreshProtection();
  }, [refreshProtection, shakePeekEnabled]);

  const handleExport = async () => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    if (session.status !== 'signed_in' || session.source !== 'api' || !session.accessToken) {
      setExportState('error');
      return;
    }
    setExportState('busy');
    try {
      const data = await api.exportMyData(session.accessToken);
      const payload = JSON.stringify(data, null, 2);
      await Share.share({ message: payload, title: 'dijital-gardiyan-verilerim.json' });
      setExportState('done');
    } catch {
      setExportState('error');
    }
  };

  const confirmDelete = async () => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    if (session.status !== 'signed_in' || session.source !== 'api' || !session.accessToken) {
      setDeleteState('error');
      return;
    }
    setDeleteState('busy');
    try {
      await api.deleteAccount(session.accessToken);
      setDeleteOpen(false);
      setDeleteState('idle');
      await clearApiSession();
      router.replace('/(auth)/sign-in');
    } catch {
      setDeleteState('error');
    }
  };

  // Kullanıcı adı uydurulmaz: yalnızca gerçek oturum varsa e-posta gösterilir.
  const email = session.status === 'signed_in' ? session.email : null;

  const totalFocusMinutes = Math.round(focus.totalFocusSeconds / 60);
  // Sunucu XP'si varsa seviye oradan gelir; yoksa cihaz içi ilerleme ayrı
  // etiketle gösterilir (uydurma XP yok).
  const serverXp = xp.state.status === 'ready' ? xp.state.level : null;
  const deviceLevel = Math.min(50, Math.floor(totalFocusMinutes / 120) + 1);
  const level = serverXp?.level ?? deviceLevel;
  const levelProgress = serverXp ? serverXp.progress * 100 : ((totalFocusMinutes % 120) / 120) * 100;
  const levelCaption = serverXp ? t('profile.serverXp') : t('profile.deviceXp');

  const premiumLabel =
    entitlement.state.status === 'ready'
      ? entitlement.state.pro || entitlement.state.family
        ? t('profile.premiumPro')
        : t('profile.free')
      : entitlement.state.status === 'loading'
        ? t('common.loading')
        : t('profile.free');

  return (
    <Screen tabBarSpace>
      <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40, marginTop: 2 }]}>
        {t('profile.title')}
      </Text>

      <SketchCard tone="lavender" seed={151} padding={16} rotate={-0.5} tape style={{ marginTop: 12 }} hatch>
        <View style={styles.userRow}>
          <View style={[styles.avatar, { backgroundColor: design.colors.card }]}>
            <Illustration name="mascot-guardian" size={64} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[design.type.title, { color: design.colors.ink, fontSize: 28 }]} numberOfLines={1}>
              {email ?? t('profile.guest')}
            </Text>
            <View style={styles.badgeRow}>
              <SketchBadge
                label={premiumLabel}
                tone={entitlement.state.status === 'ready' && (entitlement.state.pro || entitlement.state.family) ? 'mint' : 'butter'}
                icon="star"
              />
              <SketchBadge
                label={serverXp ? `${level}. seviye · ${xp.state.status === 'ready' ? xp.state.total : 0} XP` : `Seviye ${level}`}
                tone="mint"
                icon="sparkle"
              />
            </View>
          </View>
        </View>

        <View style={{ marginTop: 12 }}>
          <SketchProgressBar
            value={levelProgress / 100}
            tone="mint"
            label={levelCaption}
            valueLabel={serverXp ? `${Math.round(levelProgress)}%` : `${totalFocusMinutes} dk`}
            seed={41}
          />
        </View>
      </SketchCard>

      {!signedIn ? (
        <SketchCard tone="butter" seed={157} padding={14} rotate={0.4} style={{ marginTop: 12 }}>
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>
            {t('guest.settingsTitle')}
          </Text>
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
            {t('guest.settingsBody')}
          </Text>
          <SketchButton
            label={t('guest.signInCta')}
            icon="user"
            size="sm"
            fullWidth
            style={{ marginTop: 8 }}
            onPress={goToSignIn}
          />
        </SketchCard>
      ) : null}

      <View style={styles.statRow}>
        <MiniStat label={t('focus.completed')} value={`${focus.completedSessions}`} icon="check" tone="mint" />
        <MiniStat label={t('home.streak')} value={`${usage.streak}`} icon="flame" tone="butter" />
        <MiniStat label={t('limits.title')} value={`${limits.length}`} icon="lock" tone="blush" />
      </View>

      <SectionTitle>{t('profile.settings')}</SectionTitle>
      <SketchCard tone="plain" seed={163} padding={14}>
        <ListRow
          icon="moon"
          title={t('profile.appearance')}
          subtitle={theme === 'ink' ? t('profile.ink') : t('profile.paper')}
          right={
            <SketchSwitch
              value={theme === 'ink'}
              onChange={(next) => setTheme(next ? 'ink' : 'paper')}
              label={t('profile.appearance')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="share"
          title={t('profile.language')}
          subtitle={language === 'tr' ? 'Türkçe' : 'English'}
          right={
            <SketchSwitch
              value={language === 'en'}
              onChange={(next) => setLanguage(next ? 'en' : 'tr')}
              label={t('profile.language')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <View style={{ paddingVertical: 6 }}>
          <ListRow
            icon="sparkle"
            title={t('profile.motion')}
            subtitle={t('profile.motionHint')}
            right={
              <View style={styles.motionRow}>
                {(['full', 'soft', 'off'] as const).map((level) => {
                  const active = motion === level;
                  return (
                    <Pressable
                      key={level}
                      onPress={() => {
                        setMotion(level);
                        if (level !== 'off') haptic('light');
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.motionChip,
                        {
                          backgroundColor: active ? design.colors.mint : design.colors.cardAlt,
                          borderColor: design.colors.ink,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Text style={[design.type.label, { color: design.colors.ink, fontSize: 12 }]}>
                        {level === 'full'
                          ? t('profile.motionFull')
                          : level === 'soft'
                            ? t('profile.motionSoft')
                            : t('profile.motionOff')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            }
          />
        </View>
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="sparkle"
          title={t('profile.haptics')}
          subtitle={t('profile.hapticsHint')}
          right={
            <SketchSwitch
              value={haptics}
              onChange={(next) => {
                setHaptics(next);
                if (next) haptic('light');
              }}
              label={t('profile.haptics')}
            />
          }
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="target"
          title={t('profile.goal')}
          subtitle={formatDuration(dailyGoalSeconds, locale)}
          onPress={() => router.push('/goal-editor')}
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="trophy"
          title={t('profile.achievements')}
          subtitle={t('profile.achievementsHint')}
          onPress={() => router.push('/achievements')}
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="star"
          title={t('profile.premium')}
          subtitle={premiumLabel}
          onPress={() => router.push('/premium')}
        />
      </SketchCard>

      <SectionTitle>{t('profile.privacy')}</SectionTitle>
      <SketchCard tone="plain" seed={171} padding={14}>
        <ListRow
          icon="share"
          title={t('profile.cloud')}
          subtitle={
            !signedIn
              ? t('guest.requiresAccount')
              : cloudSync.pending > 0
                ? `${cloudSync.message} · ${t('profile.cloudPending', { count: cloudSync.pending })}`
                : cloudSync.message
          }
          onPress={signedIn ? cloudSync.run : goToSignIn}
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="share"
          title={t('profile.logoLookup')}
          subtitle={t('profile.logoLookupHint')}
          right={<SketchSwitch value={logoLookup} onChange={setLogoLookup} label={t('profile.logoLookup')} />}
        />
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="shield"
          title={t('profile.exportData')}
          subtitle={
            !signedIn
              ? t('guest.requiresAccount')
              : exportState === 'busy'
                ? t('common.loading')
                : exportState === 'done'
                  ? t('profile.exportDone')
                  : t('profile.exportHint')
          }
          onPress={() => void handleExport()}
        />
        {signedIn ? (
          <>
            <SketchDivider style={{ marginVertical: 4 }} />
            <ListRow
              icon="trash"
              title={t('profile.deleteAccount')}
              subtitle={deleteState === 'busy' ? t('common.loading') : deleteState === 'error' ? t('profile.deleteError') : t('profile.deleteHint')}
              onPress={() => setDeleteOpen(true)}
            />
          </>
        ) : null}
        <SketchDivider style={{ marginVertical: 4 }} />
        <ListRow
          icon="bell"
          title={t('profile.notifications')}
          subtitle={t('profile.notificationsHint')}
          onPress={() => router.push('/notifications')}
        />
        {Platform.OS === 'android' ? (
          <>
            <SketchDivider style={{ marginVertical: 4 }} />
            <ListRow
              icon="apps"
              title={t('profile.shakeTitle')}
              subtitle={t('profile.shakeHint')}
              right={
                <SketchSwitch
                  value={shakePeekEnabled}
                  label={t('profile.shakeTitle')}
                  onChange={(next) => {
                    setShakePeekEnabled(next);
                    refreshProtection();
                  }}
                />
              }
            />
            {shakePeekEnabled && protection && !protection.serviceRunning ? (
              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{t('perm.serviceStoppedHint')}</Text>
                <SketchButton
                  label={t('perm.openSettings')}
                  size="sm"
                  variant="outline"
                  onPress={() => void openAccessibilitySettings()}
                />
              </View>
            ) : null}
          </>
        ) : null}
      </SketchCard>

      <View style={{ marginTop: 18, gap: 10 }}>
        <SketchButton
          label={email ? t('profile.signOut') : t('auth.signIn')}
          variant={email ? 'outline' : 'primary'}
          icon={email ? 'arrowLeft' : 'user'}
          fullWidth
          onPress={async () => {
            if (session.status !== 'signed_in') {
              router.push('/(auth)/sign-in');
              return;
            }
            if (session.source === 'api') {
              await clearApiSession();
              return;
            }
            await supabase.auth.signOut();
          }}
        />
        <Text style={[design.type.captionItalic, styles.about, { color: design.colors.inkSoft }]}>
          {t('profile.about')} · v0.2.0
        </Text>
      </View>

      <SketchModal
        visible={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteState('idle');
        }}
        title={t('profile.deleteTitle')}
        seed={401}
      >
        <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>{t('profile.deleteBody')}</Text>
        {deleteState === 'error' ? (
          <Text style={[design.type.caption, { color: design.colors.danger, marginTop: 8 }]}>
            {t('profile.deleteError')}
          </Text>
        ) : null}
        <View style={{ marginTop: 14, gap: 8 }}>
          <SketchButton
            label={t('profile.deleteConfirm')}
            icon="trash"
            variant="primary"
            fullWidth
            onPress={() => void confirmDelete()}
            disabled={deleteState === 'busy'}
          />
          <SketchButton
            label={t('common.cancel')}
            variant="ghost"
            fullWidth
            onPress={() => {
              setDeleteOpen(false);
              setDeleteState('idle');
            }}
          />
        </View>
      </SketchModal>
    </Screen>
  );
}

function MiniStat({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: 'check' | 'flame' | 'lock';
  tone: 'mint' | 'butter' | 'blush';
}) {
  const design = useDesign();
  return (
    <SketchCard tone={tone} padding={10} radius={14} seed={icon.length * 23} style={{ flex: 1 }}>
      <SketchIcon name={icon} size={15} color={design.colors.ink} strokeWidth={1.8} />
      <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20, marginTop: 2 }]}>{value}</Text>
      <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 8.5 }]} numberOfLines={1}>
        {label}
      </Text>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 62, height: 62, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  about: { textAlign: 'center' },
  motionRow: { flexDirection: 'row', gap: 6 },
  motionChip: {
    minHeight: 44,
    minWidth: 54,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1.4,
  },
});
