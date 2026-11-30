export type ProfileHit = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type RawProfileHit = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

/** Sunucu arama sonucunu arayüz modeline çevirir (saf, test edilebilir). */
export function mapProfileHits(raw: readonly RawProfileHit[]): ProfileHit[] {
  return raw.map((row) => ({
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name?.trim() || row.username,
    avatarUrl: row.avatar_url ?? null,
  }));
}
