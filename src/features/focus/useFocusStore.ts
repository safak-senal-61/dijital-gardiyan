import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { getCachedSession } from '@/features/cloud/useSession';
import { stopFocusBlock } from '@/features/usage/usageModule';
import { api, isApiConfigured } from '@/lib/api';
import { safeStorage } from '@/store/safeStorage';

export type FocusStatus = 'idle' | 'running' | 'paused' | 'completed';

type FocusState = {
  status: FocusStatus;
  durationSeconds: number;
  /** Epoch ms. Duraklatıldığında null. */
  startedAt: number | null;
  /** Duraklatma öncesi biriken süre (ms). */
  accumulatedMs: number;
  pausedAt: number | null;
  blockedApps: string[];
  /** Native engelleme gerçekten aktif mi? Uydurma başarı kaydı engellenir. */
  nativeBlockActive: boolean;
  completedSessions: number;
  /** Engelleme aktifken tamamlanan oturumlar. */
  protectedSessions: number;
  /** Engelleme olmadan tamamlanan oturumlar; "korumalı" sayılmaz. */
  unprotectedSessions: number;
  totalFocusSeconds: number;
  /** Sunucudaki odak oturumunun kimliği; XP yalnızca sunucu onayıyla yazılır. */
  sessionId: string | null;
  /** Sunucudan dönen gerçek XP; istemci kendi XP'sini yazmaz. */
  lastAwardedXp: number | null;
  /** Sunucuyla eşitleme hatası (varsa) — kullanıcıya gösterilir, gizlenmez. */
  syncError: string | null;
  syncing: boolean;
  start: (minutes: number, blockedApps: string[], nativeBlockActive: boolean) => Promise<void>;
  pause: () => void;
  resume: () => void;
  finish: (earnedSeconds: number, completed: boolean) => Promise<void>;
  reset: () => void;
  restore: () => void;
};

export const useFocusStore = create<FocusState>()(
  persist(
    (set, get) => ({
      status: 'idle',
      durationSeconds: 25 * 60,
      startedAt: null,
      accumulatedMs: 0,
      pausedAt: null,
      blockedApps: [],
      nativeBlockActive: false,
      completedSessions: 0,
      protectedSessions: 0,
      unprotectedSessions: 0,
      totalFocusSeconds: 0,
      sessionId: null,
      lastAwardedXp: null,
      syncError: null,
      syncing: false,

      start: async (minutes, blockedApps, nativeBlockActive) => {
        const session = getCachedSession();
        const token = session.status === 'signed_in' ? session.accessToken : null;
        let sessionId: string | null = null;

        if (isApiConfigured && token) {
          set({ syncing: true, syncError: null });
          try {
            const started = await api.startFocus(token, minutes * 60);
            sessionId = started.session.id;
          } catch (failure) {
            // Sunucu oturumu açılamazsa sayaç başlatılmaz: XP'si doğrulanamayan
            // bir oturum "kazanılmış" gibi gösterilmez.
            set({
              syncing: false,
              syncError: failure instanceof Error ? failure.message : 'Odak oturumu başlatılamadı',
            });
            return;
          }
        }

        set({
          status: 'running',
          durationSeconds: minutes * 60,
          startedAt: Date.now(),
          accumulatedMs: 0,
          pausedAt: null,
          blockedApps,
          nativeBlockActive,
          sessionId,
          lastAwardedXp: null,
          syncing: false,
          syncError: sessionId ? null : 'Sunucuya bağlı değilsin: bu oturumun XP’si kaydedilmez.',
        });
      },

      pause: () => {
        const { startedAt, accumulatedMs } = get();
        if (!startedAt) return;
        set({
          status: 'paused',
          accumulatedMs: accumulatedMs + (Date.now() - startedAt),
          startedAt: null,
          pausedAt: Date.now(),
        });
      },

      resume: () => {
        if (get().status !== 'paused') return;
        set({ status: 'running', startedAt: Date.now(), pausedAt: null });
      },

      finish: async (earnedSeconds, completed) => {
        void stopFocusBlock().catch(() => {});
        const { sessionId } = get();
        const session = getCachedSession();
        const token = session.status === 'signed_in' ? session.accessToken : null;
        let awarded: number | null = null;
        let syncError: string | null = null;

        if (sessionId && token && isApiConfigured) {
          set({ syncing: true });
          try {
            if (earnedSeconds > 0) {
              const result = await api.completeFocus(token, sessionId, earnedSeconds);
              awarded = result.awarded;
            } else {
              await api.cancelFocus(token, sessionId);
            }
          } catch (failure) {
            syncError = failure instanceof Error ? failure.message : 'Oturum sunucuya kaydedilemedi';
          }
        }

        set((s) => ({
          status: completed ? 'completed' : 'idle',
          startedAt: null,
          pausedAt: null,
          accumulatedMs: 0,
          completedSessions: s.completedSessions + (completed ? 1 : 0),
          // Engelleme aktif değilse oturum "korumalı" sayılmaz; bu ayrım gizlenmez.
          protectedSessions: s.protectedSessions + (completed && s.nativeBlockActive ? 1 : 0),
          unprotectedSessions: s.unprotectedSessions + (completed && !s.nativeBlockActive ? 1 : 0),
          totalFocusSeconds: s.totalFocusSeconds + Math.max(0, earnedSeconds),
          sessionId: null,
          lastAwardedXp: awarded,
          syncing: false,
          syncError,
        }));
      },

      reset: () => {
        void stopFocusBlock().catch(() => {});
        set({ status: 'idle', startedAt: null, accumulatedMs: 0, pausedAt: null, blockedApps: [], nativeBlockActive: false });
      },

      /**
       * Uygulama kapanıp açıldığında oturumu kurtarır. Cihaz yeniden başlatıldıysa
       * geçen süre hedeften büyükse oturum tamamlanmış sayılmaz; 'idle' döner.
       */
      restore: () => {
        const { status, startedAt, accumulatedMs, durationSeconds } = get();
        if (status !== 'running' || !startedAt) return;
        const elapsed = accumulatedMs + (Date.now() - startedAt);
        if (elapsed >= durationSeconds * 1000) {
          set({ status: 'completed', accumulatedMs: durationSeconds * 1000, startedAt: null });
        }
      },
    }),
    {
      name: 'gardiyan-focus-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: ({
        status,
        durationSeconds,
        startedAt,
        accumulatedMs,
        pausedAt,
        blockedApps,
        nativeBlockActive,
        completedSessions,
        protectedSessions,
        unprotectedSessions,
        totalFocusSeconds,
        sessionId,
      }) => ({
        status,
        durationSeconds,
        startedAt,
        accumulatedMs,
        pausedAt,
        blockedApps,
        nativeBlockActive,
        completedSessions,
        protectedSessions,
        unprotectedSessions,
        totalFocusSeconds,
        sessionId,
      }),
    },
  ),
);

/** Kalan süreyi ms cinsinden hesaplar (duvar saati farkına dayanır). */
export function remainingMs(state: {
  durationSeconds: number;
  startedAt: number | null;
  accumulatedMs: number;
  status: FocusStatus;
}): number {
  const totalMs = state.durationSeconds * 1000;
  if (state.status === 'paused') return Math.max(0, totalMs - state.accumulatedMs);
  if (!state.startedAt) return Math.max(0, totalMs - state.accumulatedMs);
  const elapsed = state.accumulatedMs + (Date.now() - state.startedAt);
  return Math.max(0, totalMs - elapsed);
}
