import { api } from '@/lib/api';

import { anyAuthConfigured, loadSession } from '@/features/cloud/useSession';

/**
 * Yarışma verisi yalnızca sunucudan gelir. Yerelde hiçbir sıralama üretilmez;
 * oturum yoksa ekran "çevrimdışı" durumunu gösterir.
 */

export type ChallengeSummary = {
  id: string;
  title: string;
  description: string;
  type: string;
  startDate: string;
  endDate: string;
  status: string;
  creatorId: string;
  participants: number;
  joined: boolean;
};

export type ChallengeStanding = {
  userId: string;
  username: string;
  displayName: string;
  score: number;
  daysTracked: number;
  daysGoalMet: number;
  focusMinutes: number;
  rank: number;
};

export type ChallengeDetail = {
  challenge: { id: string; title: string; description: string; startDate: string; endDate: string; status: string };
  joined: boolean;
  standings: ChallengeStanding[];
  me: { rank: number; score: number } | null;
  note?: string;
};

export type ChallengesResult =
  | { status: 'ready'; challenges: ChallengeSummary[] }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const token = async (): Promise<string | null> => {
  if (!anyAuthConfigured) return null;
  const session = await loadSession();
  if (session.status !== 'signed_in' || session.source !== 'api') return null;
  return session.accessToken;
};

export async function fetchChallenges(): Promise<ChallengesResult> {
  if (!anyAuthConfigured) return { status: 'not_configured' };
  const session = await loadSession();
  if (session.status !== 'signed_in') return { status: 'signed_out' };
  const access = await token();
  if (!access) return { status: 'not_configured' };
  try {
    const { challenges } = await api.challenges(access);
    return { status: 'ready', challenges };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}

export async function fetchChallengeDetail(id: string): Promise<ChallengeDetail | { error: string }> {
  const access = await token();
  if (!access) return { error: 'signed_out' };
  try {
    return await api.challenge(access, id);
  } catch (error) {
    return { error: describe(error) };
  }
}

export type CreateChallengeInput = {
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  type?: 'discipline' | 'focus' | 'custom';
};

export type MutationResult = { status: 'ok' } | { status: 'skipped' } | { status: 'error'; message: string };

export async function createChallenge(input: CreateChallengeInput): Promise<MutationResult> {
  const access = await token();
  if (!access) return { status: 'skipped' };
  try {
    await api.createChallenge(access, input);
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}

export async function joinChallenge(id: string): Promise<MutationResult> {
  const access = await token();
  if (!access) return { status: 'skipped' };
  try {
    await api.joinChallenge(access, id);
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}

export async function leaveChallenge(id: string): Promise<MutationResult> {
  const access = await token();
  if (!access) return { status: 'skipped' };
  try {
    await api.leaveChallenge(access, id);
    return { status: 'ok' };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}
