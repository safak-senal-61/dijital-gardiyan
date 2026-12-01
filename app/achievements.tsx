import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon, SketchProgressBar } from '@/components/hand-drawn';
import { EmptyState } from '@/components/layout/Bits';
import { Screen } from '@/components/layout/Screen';
import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';
import { useTasks } from '@/features/gamification/useTasks';
import { api } from '@/lib/api';
import { useDesign } from '@/design-system/theme';

type Achievement = {
  code: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  progress: number;
  unlockedAt: string | null;
};

type Result =
  | { status: 'ready'; achievements: Achievement[]; unlockedCount: number; metrics: { goalDays: number; streak: number; focusSessions: number; focusMinutes: number } }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

async function fetchAchievements(): Promise<Result> {
  if (!anyAuthConfigured) return { status: 'not_configured' };
  const session = await loadSession();
  if (session.status !== 'signed_in') return { status: 'signed_out' };
  if (session.source !== 'api' || !session.accessToken) return { status: 'not_configured' };
  try {
    const result = await api.achievements(session.accessToken);
    return { status: 'ready', ...result };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

/** Başarımlar sunucudaki doğrulanmış metriklerden hesaplanır; istemci ilerleme göndermez. */
export default function AchievementsScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ['achievements'], queryFn: fetchAchievements, retry: 0, staleTime: 60_000 });
  const data = query.data;
  const tasks = useTasks();

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[design.type.display, { color: design.colors.ink, fontSize: 36 }]}>{t('achievements.title')}</Text>
          <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -4, fontSize: 15 }]}>
            {t('achievements.subtitle')}
          </Text>
        </View>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>

      {data?.status === 'ready' ? (
        <>
          <View style={{ marginTop: 10 }}>
            <SketchBadge
              label={t('achievements.unlocked', { count: data.unlockedCount, total: data.achievements.length })}
              tone="butter"
              icon="trophy"
            />
          </View>
          <View style={{ gap: 10, marginTop: 12 }}>
            {data.achievements.map((item, index) => {
              const done = item.unlockedAt !== null;
              const ratio = item.target > 0 ? Math.min(1, item.progress / item.target) : 0;
              return (
                <SketchCard
                  key={item.code}
                  tone={done ? 'mint' : 'plain'}
                  padding={14}
                  seed={310 + index * 7}
                  rotate={index % 2 ? 0.35 : -0.35}
                >
                  <View style={styles.row}>
                    <View style={[styles.well, { backgroundColor: done ? design.colors.card : design.colors.inkFaint }]}>
                      <SketchIcon name={done ? 'trophy' : 'lock'} size={18} color={design.colors.ink} strokeWidth={1.7} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15.5 }]}>{item.title}</Text>
                      <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>{item.description}</Text>
                    </View>
                    {done ? <SketchBadge label={t('achievements.done')} tone="mint" dot dotColor={design.colors.success} /> : null}
                  </View>
                  {!done ? (
                    <View style={{ marginTop: 10 }}>
                      <SketchProgressBar
                        value={ratio}
                        tone="lavender"
                        height={9}
                        label={`${item.progress} / ${item.target}`}
                        valueLabel={t('achievements.progress', {
                          percent: Math.round(ratio * 100),
                        })}
                        seed={item.code.length * 11}
                      />
                    </View>
                  ) : null}
                </SketchCard>
              );
            })}
          </View>
          {tasks && tasks.tasks.length > 0 ? (
            <View style={{ marginTop: 18 }}>
              <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 20 }]}>
                {t('achievements.tasksTitle')}
              </Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {tasks.tasks.map((task) => (
                  <SketchCard key={task.key} tone={task.done ? 'mint' : 'plain'} padding={12} seed={420 + task.key.length * 7}>
                    <View style={styles.row}>
                      <View style={[styles.well, { backgroundColor: task.done ? design.colors.card : design.colors.inkFaint }]}>
                        <SketchIcon name={task.done ? 'check' : 'hourglass'} size={18} color={design.colors.ink} strokeWidth={1.7} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]}>
                          {t(`achievements.tasks.${task.key}`)}
                        </Text>
                        <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                          {t('achievements.tasksProgress', { current: task.current, goal: task.goal })}
                        </Text>
                      </View>
                      {task.done ? <SketchBadge label={t('achievements.done')} tone="mint" dot dotColor={design.colors.success} /> : null}
                    </View>
                  </SketchCard>
                ))}
              </View>
              <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
                {t('achievements.tasksNote', { count: tasks.completed })}
              </Text>
            </View>
          ) : null}
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 12 }]}>
            {t('achievements.metricsNote', {
              goalDays: data.metrics.goalDays,
              streak: data.metrics.streak,
              minutes: data.metrics.focusMinutes,
            })}
          </Text>
        </>
      ) : query.isFetching ? (
        <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: 16, fontSize: 15 }]}>
          {t('common.loading')}
        </Text>
      ) : (
        <View style={{ marginTop: 12 }}>
          <EmptyState
            art="state-trophy"
            title={t('achievements.offlineTitle')}
            body={
              data?.status === 'error'
                ? `${t('achievements.loadError')}: ${data.message}`
                : data?.status === 'signed_out'
                  ? t('challenges.signedOutBody')
                  : t('achievements.offlineBody')
            }
            action={
              <SketchButton
                label={t('achievements.retry')}
                variant="outline"
                size="sm"
                icon="refresh"
                onPress={() => void query.refetch()}
              />
            }
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  well: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
