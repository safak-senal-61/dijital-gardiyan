import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon, SketchInput, SketchModal } from '@/components/hand-drawn';
import { SketchDatePicker } from '@/components/hand-drawn/SketchDatePicker';
import { formatDateInput } from '@/lib/inputMasks';
import { EmptyState, LinkAction } from '@/components/layout/Bits';
import { Screen, SectionTitle } from '@/components/layout/Screen';
import { useUsage } from '@/features/usage/useUsage';
import { GuestBanner } from '@/features/auth/GuestBanner';
import { goToSignIn, useRequireAuth } from '@/features/auth/useRequireAuth';
import {
  createChallenge,
  fetchChallengeDetail,
  fetchChallenges,
  joinChallenge,
  leaveChallenge,
  type ChallengeDetail,
  type ChallengeSummary,
} from '@/features/social/challenges';
import { searchProfiles, sendFriendRequest, type ProfileHit } from '@/features/social/friends';
import { acceptRequest, fetchFriends, removeFriend } from '@/features/social/friendsList';
import { useLeaderboard } from '@/features/social/useLeaderboard';
import { useDesign } from '@/design-system/theme';

/**
 * Yarışmalar ekranı. Liste, katılım ve sıralama yalnızca sunucudan gelir;
 * çevrimdışıyken hiçbir sıralama uydurulmaz.
 */
export default function ChallengesScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const usage = useUsage();
  const { signedIn, requireAuth } = useRequireAuth();
  const leaderboard = useLeaderboard();
  const board = leaderboard.data;

  const [friendOpen, setFriendOpen] = useState(false);
  const [friendQuery, setFriendQuery] = useState('');
  const [friendResults, setFriendResults] = useState<ProfileHit[]>([]);
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendMessage, setFriendMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string[]>([]);

  const queryClient = useQueryClient();
  const challenges = useQuery({ queryKey: ['challenges'], queryFn: fetchChallenges, retry: 0, staleTime: 30_000 });
  const friendsQuery = useQuery({ queryKey: ['friends'], queryFn: fetchFriends, retry: 0, staleTime: 30_000 });
  const list = challenges.data?.status === 'ready' ? challenges.data.challenges : [];

  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const defaultEnd = new Date(today.getTime() + 14 * 86_400_000);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(iso(today));
  const [endDate, setEndDate] = useState(iso(defaultEnd));
  const [activeCalendar, setActiveCalendar] = useState<'start' | 'end' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [friendAction, setFriendAction] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<ChallengeDetail | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['challenges'] });

  const submitChallenge = async () => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    if (title.trim().length < 3) {
      setMessage(t('challenges.needTitle'));
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await createChallenge({
      title: title.trim(),
      description: description.trim() || undefined,
      startDate,
      endDate,
    });
    setBusy(false);
    if (result.status === 'ok') {
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setMessage(t('challenges.created'));
      refresh();
      return;
    }
    setMessage(
      result.status === 'skipped'
        ? t('profile.cloudNotConfigured')
        : `${t('challenges.createError')}: ${result.message}`,
    );
  };

  const toggleJoin = async (challenge: ChallengeSummary) => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    setMessage(null);
    const result = challenge.joined ? await leaveChallenge(challenge.id) : await joinChallenge(challenge.id);
    if (result.status === 'ok') {
      refresh();
      return;
    }
    setMessage(
      result.status === 'skipped' ? t('profile.cloudNotConfigured') : `${t('challenges.createError')}: ${result.message}`,
    );
  };

  const runFriendAction = async (username: string, action: 'accept' | 'remove') => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    setFriendAction(username);
    setMessage(null);
    const result = action === 'accept' ? await acceptRequest(username) : await removeFriend(username);
    setFriendAction(null);
    if (result.status === 'ok') {
      void queryClient.invalidateQueries({ queryKey: ['friends'] });
      return;
    }
    setMessage(
      result.status === 'skipped' ? t('profile.cloudNotConfigured') : `${t('challenges.friendsError')}: ${result.message}`,
    );
  };

  const openDetail = async (challenge: ChallengeSummary) => {
    setDetailOpen(true);
    setDetail(null);
    const result = await fetchChallengeDetail(challenge.id);
    if ('error' in result) {
      setMessage(`${t('challenges.listError')}: ${result.error}`);
      return;
    }
    setDetail(result);
  };

  const runFriendSearch = async (value: string) => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    setFriendQuery(value);
    setFriendMessage(null);
    if (value.trim().length < 2) {
      setFriendResults([]);
      return;
    }
    setFriendBusy(true);
    try {
      const found = await searchProfiles(value);
      setFriendResults(found);
      if (found.length === 0) setFriendMessage(t('challenges.friendSearchEmpty'));
    } catch (failure) {
      setFriendMessage(`${t('challenges.friendRequestError')}: ${failure instanceof Error ? failure.message : ''}`.trim());
    } finally {
      setFriendBusy(false);
    }
  };

  const requestFriend = async (hit: ProfileHit) => {
    if (!signedIn) {
      goToSignIn();
      return;
    }
    const result = await sendFriendRequest({ userId: hit.userId, username: hit.username });
    if (result.status === 'sent') {
      setSentTo((prev) => [...prev, hit.userId]);
      setFriendMessage(t('challenges.friendRequestSent'));
      return;
    }
    setFriendMessage(
      result.status === 'signed_out'
        ? t('challenges.friendSignedOut')
        : result.status === 'not_configured'
          ? t('profile.cloudNotConfigured')
          : `${t('challenges.friendRequestError')}: ${result.message}`,
    );
  };

  return (
    <Screen tabBarSpace>
      <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40, marginTop: 2 }]}>
        {t('challenges.title')}
      </Text>
      <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: -6 }]}>
        {t('challenges.subtitle')}
      </Text>

      <GuestBanner />

      <SketchCard tone="butter" seed={181} padding={16} rotate={0.6} tape style={{ marginTop: 16 }} hatch>
        <View style={styles.rowBetween}>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>{t('challenges.active')}</Text>
          <SketchBadge label={t('challenges.week')} tone="mint" icon="calendar" />
        </View>

        {challenges.isFetching && challenges.data === undefined ? (
          <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 15, marginTop: 6 }]}>
            {t('common.loading')}
          </Text>
        ) : list.length > 0 ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            {list.map((challenge) => (
              <SketchCard key={challenge.id} tone="plain" padding={12} seed={challenge.title.length + 3} radius={14}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[design.type.body, { color: design.colors.ink, fontSize: 16 }]} numberOfLines={1}>
                      {challenge.title}
                    </Text>
                    <Text style={[design.type.caption, { color: design.colors.inkSoft }]}>
                      {challenge.startDate} → {challenge.endDate} · {t('challenges.participants', { count: challenge.participants })}
                    </Text>
                  </View>
                  <SketchBadge
                    label={challenge.joined ? t('challenges.joined') : t('challenges.notJoined')}
                    tone={challenge.joined ? 'mint' : 'plain'}
                    dot
                    dotColor={challenge.joined ? design.colors.success : design.colors.inkSoft}
                  />
                </View>
                <View style={styles.buttonRow}>
                  <SketchButton
                    label={challenge.joined ? t('challenges.leave') : t('challenges.join')}
                    size="sm"
                    variant={challenge.joined ? 'outline' : 'primary'}
                    onPress={() => void toggleJoin(challenge)}
                  />
                  <SketchButton
                    label={t('challenges.standings')}
                    size="sm"
                    variant="ghost"
                    onPress={() => void openDetail(challenge)}
                  />
                </View>
              </SketchCard>
            ))}
          </View>
        ) : (
          <>
            <Text style={[design.type.title, { color: design.colors.ink, fontSize: 30, marginTop: 2 }]}>
              {t('challenges.empty')}
            </Text>
            <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 15 }]}>
              {challenges.data?.status === 'not_configured' || challenges.data?.status === 'signed_out'
                ? t('challenges.signedOutBody')
                : challenges.data?.status === 'error'
                  ? `${t('challenges.listError')}: ${challenges.data.message}`
                  : t('challenges.emptyBody')}
            </Text>
          </>
        )}

        <View style={styles.buttonRow}>
          <SketchButton
            label={t('challenges.create')}
            icon="plus"
            size="sm"
            onPress={() => requireAuth(() => setCreateOpen(true))}
          />
          <SketchButton
            label={t('challenges.invite')}
            icon="users"
            size="sm"
            variant="outline"
            onPress={() => requireAuth(() => setFriendOpen(true))}
          />
        </View>
        {message ? (
          <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>{message}</Text>
        ) : null}
        <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>
          {t('challenges.criteria')}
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
          {!signedIn ? (
            <SketchButton
              label={t('guest.signInCta')}
              icon="user"
              size="sm"
              fullWidth
              style={{ marginTop: 8 }}
              onPress={goToSignIn}
            />
          ) : null}
        </SketchCard>
      )}

      <SectionTitle
        action={
          <LinkAction label={t('challenges.addFriend')} onPress={() => requireAuth(() => setFriendOpen(true))} />
        }
      >
        {t('challenges.friends')}
      </SectionTitle>
      <SketchCard tone="plain" padding={14} seed={251}>
        {friendsQuery.data?.status === 'ready' ? (
          <>
            <Text style={[design.type.label, { color: design.colors.inkSoft, letterSpacing: 1 }]}>
              {t('challenges.pendingTitle')}
            </Text>
            {friendsQuery.data.requests.length === 0 ? (
              <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
                {t('challenges.pendingEmpty')}
              </Text>
            ) : (
              friendsQuery.data.requests.map((request) => (
                <View key={request.userId} style={styles.friendRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
                      {request.displayName}
                    </Text>
                    <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={1}>
                      @{request.username}
                    </Text>
                  </View>
                  <SketchButton
                    label={t('challenges.accept')}
                    size="sm"
                    icon="check"
                    onPress={() => void runFriendAction(request.username, 'accept')}
                    disabled={friendAction === request.username}
                  />
                  <SketchButton
                    label={t('challenges.ignore')}
                    size="sm"
                    variant="ghost"
                    onPress={() => void runFriendAction(request.username, 'remove')}
                    disabled={friendAction === request.username}
                  />
                </View>
              ))
            )}

            <View style={[styles.rankRule, { backgroundColor: design.colors.inkSoft, marginVertical: 10 }]} />

            <Text style={[design.type.label, { color: design.colors.inkSoft, letterSpacing: 1 }]}>
              {t('challenges.friendCount', { count: friendsQuery.data.friends.length })}
            </Text>
            {friendsQuery.data.friends.length === 0 ? (
              <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 4 }]}>
                {t('challenges.emptyBody')}
              </Text>
            ) : (
              friendsQuery.data.friends.map((friend) => (
                <View key={friend.userId} style={styles.friendRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
                      {friend.displayName}
                    </Text>
                    <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={1}>
                      @{friend.username}
                    </Text>
                  </View>
                  <SketchButton
                    label={t('challenges.remove')}
                    size="sm"
                    variant="ghost"
                    onPress={() => void runFriendAction(friend.username, 'remove')}
                    disabled={friendAction === friend.username}
                  />
                </View>
              ))
            )}
          </>
        ) : (
          <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 14.5 }]}>
            {friendsQuery.isFetching
              ? t('common.loading')
              : friendsQuery.data?.status === 'error'
                ? `${t('challenges.friendsError')}: ${friendsQuery.data.message}`
                : t('challenges.signedOutBody')}
          </Text>
        )}
      </SketchCard>

      <SketchCard tone="sky" seed={201} padding={14} rotate={-0.4} style={{ marginTop: 16 }}>
        <View style={styles.ruleRow}>
          <SketchIcon name="sparkle" size={18} color={design.colors.ink} strokeWidth={1.7} />
          <Text style={[design.type.body, { color: design.colors.ink, flex: 1, fontSize: 14.5 }]}>
            {t('challenges.criteria')}
          </Text>
        </View>
      </SketchCard>

      <SketchModal visible={createOpen} onClose={() => setCreateOpen(false)} title={t('challenges.createTitle')} seed={231}>
        <SketchInput label={t('challenges.titleLabel')} value={title} onChangeText={setTitle} seed={41} />
        <View style={{ height: 10 }} />
        <SketchInput label={t('challenges.descLabel')} value={description} onChangeText={setDescription} seed={43} />
        <View style={{ height: 10 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SketchInput
              label={t('challenges.startLabel')}
              value={startDate}
              onChangeText={(next) => setStartDate(formatDateInput(next, startDate))}
              keyboardType="number-pad"
              maxLength={10}
              seed={45}
            />
          </View>
          <SketchButton
            label={activeCalendar === 'start' ? 'Kapat' : 'Takvim'}
            variant="outline"
            size="sm"
            onPress={() => setActiveCalendar((c) => (c === 'start' ? null : 'start'))}
          />
        </View>
        {activeCalendar === 'start' ? (
          <View style={{ marginTop: 8 }}>
            <SketchDatePicker
              value={startDate}
              onSelect={(picked) => {
                setStartDate(picked);
                setActiveCalendar(null);
              }}
            />
          </View>
        ) : null}
        <View style={{ height: 10 }} />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SketchInput
              label={t('challenges.endLabel')}
              value={endDate}
              onChangeText={(next) => setEndDate(formatDateInput(next, endDate))}
              keyboardType="number-pad"
              maxLength={10}
              seed={47}
            />
          </View>
          <SketchButton
            label={activeCalendar === 'end' ? 'Kapat' : 'Takvim'}
            variant="outline"
            size="sm"
            onPress={() => setActiveCalendar((c) => (c === 'end' ? null : 'end'))}
          />
        </View>
        {activeCalendar === 'end' ? (
          <View style={{ marginTop: 8 }}>
            <SketchDatePicker
              value={endDate}
              onSelect={(picked) => {
                setEndDate(picked);
                setActiveCalendar(null);
              }}
            />
          </View>
        ) : null}
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>{t('challenges.dateHint')}</Text>
        {message ? (
          <Text style={[design.type.caption, { color: design.colors.ink, marginTop: 8 }]}>{message}</Text>
        ) : null}
        <View style={{ marginTop: 12 }}>
          <SketchButton label={t('challenges.save')} icon="check" fullWidth onPress={() => void submitChallenge()} disabled={busy} />
        </View>
      </SketchModal>

      <SketchModal visible={detailOpen} onClose={() => { setDetailOpen(false); setDetail(null); }} title={t('challenges.detailTitle')} seed={241}>
        {detail === null ? (
          <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 15 }]}>{t('common.loading')}</Text>
        ) : (
          <>
            <Text style={[design.type.title, { color: design.colors.ink, fontSize: 22 }]}>{detail.challenge.title}</Text>
            <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 2 }]}>
              {detail.challenge.startDate} → {detail.challenge.endDate}
            </Text>
            <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 6 }]}>
              {detail.joined ? t('challenges.joined') : t('challenges.notJoined')}
              {detail.me ? ` · #${detail.me.rank} · ${t('challenges.points', { count: detail.me.score })}` : ''}
            </Text>
            {detail.standings.length === 0 ? (
              <Text style={[design.type.body, { color: design.colors.inkSoft, fontSize: 14.5, marginTop: 10 }]}>
                {t('challenges.noStandings')}
              </Text>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                {detail.standings.map((row) => (
                  <View key={row.userId} style={styles.rankRow}>
                    <Text style={[design.type.heading, styles.rankNo, { color: design.colors.inkSoft }]}>{row.rank}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
                        {row.displayName}
                      </Text>
                      <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={1}>
                        {t('challenges.rankFocus', { minutes: row.focusMinutes })} · {t('challenges.days', { count: row.daysTracked })}
                      </Text>
                    </View>
                    <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 17 }]}>
                      {t('challenges.points', { count: row.score })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {detail.note ? (
              <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 8 }]}>{detail.note}</Text>
            ) : null}
          </>
        )}
      </SketchModal>

      <SketchModal visible={friendOpen} onClose={() => setFriendOpen(false)} title={t('challenges.friendSearchTitle')} seed={211}>
        <SketchInput
          label={t('challenges.friendSearchPlaceholder')}
          value={friendQuery}
          onChangeText={(value) => void runFriendSearch(value)}
          autoCapitalize="none"
          seed={17}
        />
        <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 6 }]}>
          {t('challenges.friendSearchHint')}
        </Text>
        {friendBusy ? (
          <Text style={[design.type.caption, { color: design.colors.inkSoft, marginTop: 8 }]}>{t('common.loading')}</Text>
        ) : null}
        {friendMessage ? (
          <Text style={[design.type.caption, { color: design.colors.ink, marginTop: 8 }]}>{friendMessage}</Text>
        ) : null}
        <View style={{ marginTop: 10, gap: 8 }}>
          {friendResults.map((hit) => {
            const sent = sentTo.includes(hit.userId);
            return (
              <View key={hit.userId} style={styles.friendRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[design.type.body, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
                    {hit.displayName}
                  </Text>
                  <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={1}>
                    @{hit.username}
                  </Text>
                </View>
                <SketchButton
                  label={sent ? t('challenges.friendRequestSent') : t('challenges.addFriend')}
                  size="sm"
                  variant="outline"
                  onPress={() => void requestFriend(hit)}
                  disabled={sent}
                />
              </View>
            );
          })}
        </View>
      </SketchModal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 8 },
  rankNo: { fontSize: 17, width: 22, textAlign: 'center' },
  rankRule: { height: 1, opacity: 0.12, marginHorizontal: 10 },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ruleRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
});
