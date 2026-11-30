/** Seviye eşikleri: sunucudaki XP toplamından hesaplanır, istemci XP göndermez. */
export const XP_PER_LEVEL = 250;
export const MAX_LEVEL = 50;

export type LevelInfo = {
  level: number;
  /** Bir sonraki seviyeye kalan XP */
  remaining: number;
  /** Bu seviye içindeki ilerleme (0-1) */
  progress: number;
  isMax: boolean;
};

export function levelFromXp(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const rawLevel = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const level = Math.min(MAX_LEVEL, rawLevel);

  if (level >= MAX_LEVEL) {
    return { level: MAX_LEVEL, remaining: 0, progress: 1, isMax: true };
  }

  const xpIntoLevel = safeXp % XP_PER_LEVEL;
  return {
    level,
    remaining: XP_PER_LEVEL - xpIntoLevel,
    progress: xpIntoLevel / XP_PER_LEVEL,
    isMax: false,
  };
}
