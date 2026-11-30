/**
 * Sıralama satırlarının saf (React Native bağımsız) modeli. Testler ve sunucu
 * yanıtı dönüşümü aynı kodu kullanır.
 */
export type LeaderboardRow = {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  points: number;
  goalRate: number;
  focusMinutes: number;
  screenMinutes: number;
  isSelf: boolean;
};

export type LeaderboardResult =
  | { status: 'ready'; rows: LeaderboardRow[] }
  | { status: 'not_configured' }
  | { status: 'signed_out' }
  | { status: 'error'; message: string };

export type RawLeaderboardRow = {
  rank: number | string;
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  points: number | string;
  goal_rate: number | string;
  focus_minutes: number | string;
  screen_minutes: number | string;
  is_self: boolean;
};

function toInt(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? 0), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Sunucu satırlarını arayüz modeline çevirir; sıralamayı sunucudan korur. */
export function mapLeaderboardRows(raw: readonly RawLeaderboardRow[]): LeaderboardRow[] {
  return raw
    .map((row) => ({
      rank: toInt(row.rank),
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name?.trim() || row.username,
      avatarUrl: row.avatar_url ?? null,
      points: Math.max(0, toInt(row.points)),
      goalRate: Math.min(100, Math.max(0, toInt(row.goal_rate))),
      focusMinutes: Math.max(0, toInt(row.focus_minutes)),
      screenMinutes: Math.max(0, toInt(row.screen_minutes)),
      isSelf: Boolean(row.is_self),
    }))
    .sort((a, b) => a.rank - b.rank);
}

