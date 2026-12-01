/**
 * Görev kuralları.
 *
 * Görevler istemciden gelen beyana göre değil, sunucudaki doğrulanmış veriye
 * (tamamlanmış odak oturumları ve hedef tutulan günler) göre değerlendirilir.
 * Aynı kural hem sıralamada hem yarışma puanında hem de `GET /v1/tasks`
 * yanıtında kullanılır; böylece üç ekran farklı sayı üretmez.
 */

export type TaskMetrics = {
  /** Pencerede tamamlanmış odak oturumlarının toplam dakikası. */
  focusMinutes: number;
  /** Penceredeki en uzun tamamlanmış oturumun dakikası. */
  longestSessionMinutes: number;
  /** Pencerede hedefi tutulan gün sayısı. */
  goalDays: number;
  /** Pencerede ölçüm yapılan gün sayısı. */
  trackedDays: number;
  /** Pencerenin gün sayısı (hafta = 7, yarışma = süre). */
  windowDays: number;
};

export type TaskKey = 'focus_25' | 'focus_120' | 'deep_45' | 'goal_3' | 'goal_all';

export type TaskDefinition = {
  key: TaskKey;
  /** Hedef değer; birim `unit` ile birlikte okunur. */
  goal: number;
  unit: 'minutes' | 'days';
};

export const TASK_CATALOG: readonly TaskDefinition[] = [
  { key: 'focus_25', goal: 25, unit: 'minutes' },
  { key: 'focus_120', goal: 120, unit: 'minutes' },
  { key: 'deep_45', goal: 45, unit: 'minutes' },
  { key: 'goal_3', goal: 3, unit: 'days' },
  { key: 'goal_all', goal: 3, unit: 'days' },
] as const;

const nonNegative = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);

/** Kuralın ölçülen değeri (ilerleme göstergesi için). */
export function taskCurrent(key: TaskKey, metrics: TaskMetrics): number {
  switch (key) {
    case 'focus_25':
    case 'focus_120':
      return nonNegative(metrics.focusMinutes);
    case 'deep_45':
      return nonNegative(metrics.longestSessionMinutes);
    case 'goal_3':
      return nonNegative(metrics.goalDays);
    case 'goal_all':
      return nonNegative(metrics.trackedDays);
    default:
      return 0;
  }
}

export function isTaskDone(key: TaskKey, metrics: TaskMetrics): boolean {
  const definition = TASK_CATALOG.find((task) => task.key === key);
  if (!definition) return false;
  if (key === 'goal_all') {
    // Tüm ölçülen günler hedefte olmalı ve en az 3 gün ölçüm bulunmalı.
    return metrics.trackedDays >= 3 && metrics.goalDays >= metrics.trackedDays;
  }
  return taskCurrent(key, metrics) >= definition.goal;
}

/** Puanlamada kullanılan tamamlanmış görev sayısı (0–5). */
export function completedTaskCount(metrics: TaskMetrics): number {
  return TASK_CATALOG.filter((task) => isTaskDone(task.key, metrics)).length;
}

export type TaskProgress = {
  key: TaskKey;
  done: boolean;
  current: number;
  goal: number;
  unit: TaskDefinition['unit'];
};

export function taskProgress(metrics: TaskMetrics): TaskProgress[] {
  return TASK_CATALOG.map((task) => ({
    key: task.key,
    done: isTaskDone(task.key, metrics),
    current: taskCurrent(task.key, metrics),
    goal: task.goal,
    unit: task.unit,
  }));
}
