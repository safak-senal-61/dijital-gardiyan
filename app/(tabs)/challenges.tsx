import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon } from '@/components/hand-drawn';
import { EmptyState } from '@/components/layout/Bits';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { useUsage } from '@/features/usage/useUsage';
import { useDesign } from '@/design-system/theme';

/**
 * Yarışmalar ekranı Faz 6'ya kadar salt okunur: gerçek katılımcı verisi
 * olmadığı için sıralama listesi UYDURULMAZ, bunun yerine boş durum ve
 * puanlama açıklaması gösterilir.
 */
export default function ChallengesScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const usage = useUsage();

  return (
    <Screen tabBarSpace>
      <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40, marginTop: 2 }]}>
        {t('challenges.title')}
      </Text>
      <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -6 }]}>
        {t('challenges.subtitle')}
      </Text>

      <SketchCard tone="butter" seed={181} padding={16} rotate={0.6} tape style={{ marginTop: 16 }} hatch>
        <View style={styles.rowBetween}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('challenges.active')}</Text>
          <SketchBadge label={t('challenges.week')} tone="mint" icon="calendar" />
        </View>
        <Text style={[design.type.title, { color: design.colors.ink, fontSize: 30, marginTop: 2 }]}>
          {t('challenges.empty')}
        </Text>
        <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 15 }]}>
          {t('challenges.emptyBody')}
        </Text>
        <View style={styles.buttonRow}>
          <SketchButton label={t('challenges.create')} icon="plus" size="sm" onPress={() => {}} disabled />
          <SketchButton label={t('challenges.invite')} icon="users" size="sm" variant="outline" onPress={() => {}} disabled />
        </View>
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('challenges.unavailable')}
        </Text>
      </SketchCard>

      <SectionTitle>{t('challenges.leaderboard')}</SectionTitle>
      <View style={styles.podium}>
        {[2, 1, 3].map((rank) => (
          <SketchCard
            key={rank}
            tone={rank === 1 ? 'lavender' : 'plain'}
            padding={10}
            radius={14}
            seed={190 + rank}
            rotate={rank === 1 ? -0.8 : 0.6}
            style={[styles.podiumCard, rank === 1 ? styles.podiumFirst : null]}
          >
            <SketchIcon name="trophy" size={rank === 1 ? 24 : 19} color={design.colors.ink} strokeWidth={1.6} />
            <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 22 }]}>#{rank}</Text>
            <Text style={[design.type.label, { color: design.colors.inkSoft, fontSize: 8.5 }]} numberOfLines={1}>
              {t('challenges.noParticipants')}
            </Text>
          </SketchCard>
        ))}
      </View>

      <SectionTitle>{t('challenges.friends')}</SectionTitle>
      <EmptyState
        aiArt="ai-challenge"
        title={t('challenges.empty')}
        body={t('challenges.emptyBody')}
        action={
          <SketchButton label={t('challenges.addFriend')} icon="plus" variant="outline" size="sm" onPress={() => {}} disabled />
        }
      />

      <SketchCard tone="sky" seed={201} padding={14} rotate={-0.4} style={{ marginTop: 16 }}>
        <View style={styles.ruleRow}>
          <SketchIcon name="sparkle" size={18} color={design.colors.ink} strokeWidth={1.7} />
          <Text style={[design.type.body, { color: design.colors.ink, flex: 1, fontSize: 14.5 }]}>
            {t('challenges.criteria')}
          </Text>
        </View>
        {usage.isDemo ? (
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 6 }]}>
            {t('home.demoBadge')}
          </Text>
        ) : null}
      </SketchCard>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  podium: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  podiumCard: { flex: 1, alignItems: 'center', gap: 2, minHeight: 92, justifyContent: 'center' },
  podiumFirst: { minHeight: 112 },
  ruleRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});
