import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchDivider, SketchIcon } from '@/components/hand-drawn';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { useEntitlement } from '@/features/premium/useEntitlement';
import { useDesign } from '@/design-system/theme';

/**
 * Premium ekranı. Yetki sunucudan okunur; ödeme altyapısı bu derlemede
 * bağlı olmadığı için satın alma düğmesi bilerek yok — çalışmayan bir
 * ödeme akışı gösterilmez.
 */
export default function PremiumScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const entitlement = useEntitlement();
  const state = entitlement.state;

  const statusLabel =
    state.status === 'ready'
      ? state.pro || state.family
        ? t('profile.premiumPro')
        : t('profile.premiumNone')
      : state.status === 'not_configured'
        ? t('profile.cloudNotConfigured')
        : state.status === 'loading'
          ? t('premium.checking')
          : state.status === 'signed_out'
            ? t('profile.cloudSignedOut')
            : t('profile.premiumCheckUnavailable');

  const expires =
    state.status === 'ready' && state.expiresAt
      ? new Date(state.expiresAt).toLocaleDateString(i18n.language === 'tr' ? 'tr-TR' : 'en-GB')
      : null;

  const benefits = ['premium.b1', 'premium.b2', 'premium.b3', 'premium.b4'] as const;

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('premium.title')}</Text>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>
      <Text style={[design.type.note, { color: design.colors.inkSoft, marginTop: -4 }]}>{t('premium.subtitle')}</Text>

      <SketchCard tone="lavender" padding={16} seed={301} rotate={-0.4} style={{ marginTop: 14 }} hatch>
        <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('premium.current')}</Text>
        <Text style={[design.type.title, { color: design.colors.ink, fontSize: 30, marginTop: 2 }]}>{statusLabel}</Text>
        {expires ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
            {t('premium.expires', { date: expires })}
          </Text>
        ) : null}
        <View style={{ marginTop: 10 }}>
          <SketchBadge
            label={state.status === 'ready' && (state.pro || state.family) ? t('profile.premiumPro') : t('profile.premiumNone')}
            tone={state.status === 'ready' && (state.pro || state.family) ? 'mint' : 'butter'}
            icon="star"
          />
        </View>
      </SketchCard>

      <SectionTitle>{t('premium.benefits')}</SectionTitle>
      <SketchCard tone="plain" padding={14} seed={311}>
        {benefits.map((key, index) => (
          <View key={key}>
            <View style={styles.benefitRow}>
              <SketchIcon name="check" size={18} color={design.colors.success} strokeWidth={2} />
              <Text style={[design.type.body, { color: design.colors.ink, flex: 1, fontSize: 15 }]}>{t(key)}</Text>
            </View>
            {index < benefits.length - 1 ? <SketchDivider style={{ marginVertical: 2 }} /> : null}
          </View>
        ))}
      </SketchCard>

      <SketchCard tone="sky" padding={14} seed={321} rotate={0.3} style={{ marginTop: 16 }}>
        <Text style={[design.type.body, { color: design.colors.ink, fontSize: 14.5 }]}>{t('premium.unavailable')}</Text>
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 6 }]}>{t('premium.unavailableBody')}</Text>
      </SketchCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 8 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
});
