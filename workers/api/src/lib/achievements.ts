/**
 * Başarım kataloğu ve açılma kuralları.
 *
 * Katalog kodda tutulur (tek doğruluk kaynağı); veritabanında yalnızca kimin
 * hangi başarımı ne zaman açtığı yazar. Kurallar yalnızca sunucunun
 * doğruladığı verilerle beslenir.
 */

export type AchievementMetrics = {
  /** Hedefin tutulduğu toplam gün sayısı. */
  goalDays: number;
  /** Kesintisiz hedef serisi (gün). */
  streak: number;
  /** Tamamlanmış odak oturumu sayısı. */
  focusSessions: number;
  /** Tamamlanmış odak dakikası toplamı. */
  focusMinutes: number;
};

export type Achievement = {
  code: string;
  title: string;
  description: string;
  icon: string;
  /** İlerleme göstergesi için hedef değer; 0 ise sayısal ilerleme yok. */
  target: number;
  progress: (metrics: AchievementMetrics) => number;
};

export const ACHIEVEMENTS: readonly Achievement[] = [
  {
    code: 'first_step',
    title: 'İlk Adım',
    description: 'İlk gününde ekran süresi hedefini tuttun.',
    icon: '🌱',
    target: 1,
    progress: (m) => m.goalDays,
  },
  {
    code: 'streak_3',
    title: 'Üç Gün Üst Üste',
    description: 'Üç gün boyunca hedefin altında kaldın.',
    icon: '🔥',
    target: 3,
    progress: (m) => m.streak,
  },
  {
    code: 'streak_7',
    title: 'Bir Hafta Denge',
    description: 'Yedi gün kesintisiz hedefini tuttun.',
    icon: '🛡️',
    target: 7,
    progress: (m) => m.streak,
  },
  {
    code: 'focus_master',
    title: 'Odak Ustası',
    description: 'On odak oturumunu tamamladın.',
    icon: '🎯',
    target: 10,
    progress: (m) => m.focusSessions,
  },
  {
    code: 'focus_100h',
    title: 'Yüz Saat Odak',
    description: 'Toplam 100 saat odaklanma biriktirdin.',
    icon: '⏳',
    target: 6000,
    progress: (m) => m.focusMinutes,
  },
  {
    code: 'balanced_month',
    title: 'Dengeli Ay',
    description: 'Toplam 20 gün hedefini tuttun.',
    icon: '📅',
    target: 20,
    progress: (m) => m.goalDays,
  },
];

/** Verilen metriklerle açılmış olması gereken başarımların kodları. */
export function unlockedCodes(metrics: AchievementMetrics): string[] {
  return ACHIEVEMENTS.filter((achievement) => achievement.progress(metrics) >= achievement.target).map(
    (achievement) => achievement.code,
  );
}

export function achievementByCode(code: string): Achievement | undefined {
  return ACHIEVEMENTS.find((achievement) => achievement.code === code);
}
