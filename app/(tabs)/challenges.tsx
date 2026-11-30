import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon } from '@/components/hand-drawn';
import { EmptyState } from '@/components/layout/Bits';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { useUsage } from '@/features/usage/useUsage';
import { useLeaderboard } from '@/features/social/useLeaderboard';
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
  const leaderboard = useLeaderboard();
  const board = leaderboard.data;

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
      {board?.status === 'ready' && board.rows.length > 0 ? (
        <SketchCard tone="plain" padding={6} seed={191}>
          {board.rows.map((row, index) => (
            <View key={row.userId}>
              <View style={styles.rankRow}>
                <Text style={[design.type.heading, styles.rankNo, { color: row.isSelf ? design.colors.accent : design.colors.inkSoft }]}>
                  {row.rank}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
                    {row.displayName}
                    {row.isSelf ? ` (${t('challenges.you')})` : ''}
                  </Text>
                  <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={1}>
                    {t('challenges.rankGoal', { rate: row.goalRate })} · {t('challenges.rankFocus', { minutes: row.focusMinutes })} ·{' '}
                    {t('challenges.rankScreen', { minutes: row.screenMinutes })}
                  </Text>
                </View>
                <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 18 }]}>
                  {t('challenges.points', { count: row.points })}
                </Text>
              </View>
              {index < board.rows.length - 1 ? <View style={[styles.rankRule, { backgroundColor: design.colors.inkSoft }]} /> : null}
            </View>
          ))}
        </SketchCard>
      ) : leaderboard.isPending && leaderboard.isFetching ? (
        <SketchCard tone="plain" padding={14} seed={192}>
          <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 15 }]}>{t('common.loading')}</Text>
        </SketchCard>
      ) : board?.status === 'ready' ? (
        <EmptyState
          art="state-trophy"
          title={t('challenges.emptyRank')}
          body={t('challenges.emptyRankBody')}
        />
      ) : (
        <SketchCard tone="plain" padding={14} seed={193}>
          <View style={styles.ruleRow}>
            <SketchIcon name="lock" size={18} color={design.colors.ink} strokeWidth={1.7} />
            <View style={{ flex: 1 }}>
              <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>
                {board?.status === 'signed_out' ? t('challenges.offlineTitle') : t('challenges.offlineTitle')}
              </Text>
              <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
                {board?.status === 'signed_out'
                  ? t('challenges.signedOutBody')
                  : board?.status === 'error'
                    ? `${t('challenges.loadError')}: ${board.message}`
                    : t('challenges.offlineBody')}
              </Text>
            </View>
          </View>
        </SketchCard>
      )}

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
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 8 },
  rankNo: { fontSize: 17, width: 22, textAlign: 'center' },
  rankRule: { height: 1, opacity: 0.12, marginHorizontal: 10 },
  ruleRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});
