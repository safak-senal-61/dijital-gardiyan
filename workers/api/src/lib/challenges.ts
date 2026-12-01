/**
 * Yarışma kuralları. Puan, sunucunun doğruladığı kullanım ve odak
 * verisinden hesaplanır; katılımcı sayı göndermez.
 */

import { dayDiff, isIsoDate } from './xp';

export const CHALLENGE_MAX_SPAN_DAYS = 90;
export const CHALLENGE_MIN_SPAN_DAYS = 1;

export type ChallengeInput = {
  daysTracked: number;
  daysGoalMet: number;
  focusMinutes: number;
  tasksDone: number;
};

export type ChallengeScore = {
  score: number;
  parts: { goals: number; focus: number; tasks: number };
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/**
 * Yarışma puanı: hedef %50, odak %30, görev %20.
 * Hedef oranı, yarışma penceresinde ölçüm yapılan günlere göre hesaplanır.
 */
export function challengeScore(input: ChallengeInput): ChallengeScore {
  const days = Math.max(0, Math.floor(input.daysTracked));
  const goals = days === 0 ? 0 : 50 * clamp01(input.daysGoalMet / days);
  const span = Math.max(CHALLENGE_MIN_SPAN_DAYS, Math.min(CHALLENGE_MAX_SPAN_DAYS, days || 1));
  const focus = 30 * clamp01(input.focusMinutes / (span * 60));
  const tasks = 20 * clamp01(input.tasksDone / (span * 2));
  const parts = {
    goals: Math.round(goals * 10) / 10,
    focus: Math.round(focus * 10) / 10,
    tasks: Math.round(tasks * 10) / 10,
  };
  return { score: Math.round((parts.goals + parts.focus + parts.tasks) * 10) / 10, parts };
}

export type StandingsEntry = {
  userId: string;
  username: string;
  displayName: string;
  score: number;
  daysTracked: number;
  daysGoalMet: number;
  focusMinutes: number;
};

/** Puan sırasına göre sıralar ve eşit puanda aynı sırayı verir. */
export function rankStandings(entries: readonly StandingsEntry[]): (StandingsEntry & { rank: number })[] {
  const sorted = [...entries].sort(
    (a, b) =>
      b.score - a.score ||
      b.daysGoalMet - a.daysGoalMet ||
      b.focusMinutes - a.focusMinutes ||
      a.username.localeCompare(b.username),
  );
  let lastScore: number | null = null;
  let lastRank = 0;
  return sorted.map((entry, index) => {
    const rank = lastScore !== null && entry.score === lastScore ? lastRank : index + 1;
    lastScore = entry.score;
    lastRank = rank;
    return { ...entry, rank };
  });
}

export type ChallengeValidation = { ok: true } | { ok: false; reason: string; message: string };

export function validateChallenge(
  input: { title: string; description: string; startDate: string; endDate: string },
  today: string,
): ChallengeValidation {
  if (input.title.length < 3 || input.title.length > 80) {
    return { ok: false, reason: 'invalid_title', message: 'Başlık 3-80 karakter arasında olmalı' };
  }
  if (input.description.length > 500) {
    return { ok: false, reason: 'invalid_description', message: 'Açıklama en fazla 500 karakter olabilir' };
  }
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) {
    return { ok: false, reason: 'invalid_date', message: 'Tarihler YYYY-MM-DD biçiminde olmalı' };
  }
  const span = dayDiff(input.endDate, input.startDate);
  if (span < CHALLENGE_MIN_SPAN_DAYS) {
    return { ok: false, reason: 'invalid_range', message: 'Bitiş tarihi başlangıçtan sonra olmalı' };
  }
  if (span > CHALLENGE_MAX_SPAN_DAYS) {
    return { ok: false, reason: 'invalid_range', message: `Yarışma en fazla ${CHALLENGE_MAX_SPAN_DAYS} gün sürebilir` };
  }
  if (dayDiff(input.endDate, today) < 0) {
    return { ok: false, reason: 'already_over', message: 'Bitiş tarihi geçmişte kalan yarışma oluşturulamaz' };
  }
  if (dayDiff(input.startDate, today) > 30) {
    return { ok: false, reason: 'starts_too_late', message: 'Başlangıç en fazla 30 gün sonrası olabilir' };
  }
  return { ok: true };
}
