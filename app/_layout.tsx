import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import i18n from '@/i18n';
import { fontAssets } from '@/design-system/fonts';
import { DesignProvider, useDesign } from '@/design-system/theme';
import { useSession } from '@/features/cloud/useSession';
import { GuestPrompt } from '@/features/auth/GuestPrompt';
import { GuardianSplash } from '@/components/splash/GuardianSplash';
import { NotificationNudge } from '@/features/notifications/NotificationNudge';
import { syncNotificationPlan } from '@/features/notifications/plan';
import { identifyPushUser, initOneSignal } from '@/features/notifications/push';
import { attachNotificationRouter } from '@/features/notifications/tap';
import { setShakePeekEnabled, startGuardian } from '@/features/usage/usageModule';
import { useSettingsHydrated, useSettingsStore } from '@/store/useSettingsStore';
import { palettes } from '@/design-system/tokens';

void SplashScreen.preventAutoHideAsync();

// Ağ hatası ile sunucu hatasını ayırır: yalnızca geçici hatalarda yeniden
// denenir; 4xx yanıtları boşuna tekrarlanmaz.
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  const status = (error as { status?: number } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  return true;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetry,
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: { retry: 0 },
  },
});

function RootStack() {
  const design = useDesign();
  const motion = useSettingsStore((s) => s.motion);
  // Hareket kapalıysa ekran geçişleri de anında olur; yumuşak kaydırma yerine
  // hiç animasyon kurulmaz.
  const screenAnimation = motion === 'off' ? 'none' : 'slide_from_right';
  return (
    <>
      <StatusBar style={design.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: design.colors.paper },
          animation: screenAnimation,
        }}
      >
        <Stack.Screen name="(onboarding)" options={{ animation: motion === 'off' ? 'none' : 'fade' }} />
        <Stack.Screen name="(tabs)" options={{ animation: motion === 'off' ? 'none' : 'fade' }} />
        <Stack.Screen name="limits" options={{ presentation: 'modal', animation: motion === 'off' ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="goal-editor" options={{ presentation: 'modal', animation: motion === 'off' ? 'none' : 'slide_from_bottom' }} />
        <Stack.Screen name="reports" />
        <Stack.Screen name="reels" />
        <Stack.Screen name="premium" />
        <Stack.Screen name="permissions" />
        <Stack.Screen name="notifications" options={{ presentation: 'modal', animation: motion === 'off' ? 'none' : 'slide_from_bottom' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const themeMode = useSettingsStore((s) => s.theme);
  const language = useSettingsStore((s) => s.language);
  const shakePeekEnabled = useSettingsStore((s) => s.shakePeekEnabled);
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const reviveNudges = useSettingsStore((s) => s.reviveNudges);
  const frequentRevive = useSettingsStore((s) => s.frequentRevive);
  const reminderEnabled = useSettingsStore((s) => s.reminderEnabled);
  const reminderHour = useSettingsStore((s) => s.reminderHour);
  const reminderMinute = useSettingsStore((s) => s.reminderMinute);
  const session = useSession();

  // Bildirim dokunmalarını hemen bağla: uygulama kapalıyken gelen bildirim
  // açılışta ilgili ekrana götürmeli. OneSignal motorunun kendisi ilk kareden
  // sonra başlatılır; açılışı yavaşlatmasın.
  useEffect(() => {
    const detach = attachNotificationRouter();
    const id = setTimeout(() => initOneSignal(), 500);
    return () => {
      clearTimeout(id);
      detach();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // Gardiyan servisi ilk kareden sonra başlar; açılışta JS iş parçacığını
    // ve yerel köprüyü meşgul etmez.
    const id = setTimeout(() => {
      void setShakePeekEnabled(shakePeekEnabled)
        .then(() => startGuardian())
        .catch(() => {});
    }, 900);
    return () => clearTimeout(id);
  }, [shakePeekEnabled]);

  const signedInUserId = session.status === 'signed_in' ? session.userId : null;

  useEffect(() => {
    identifyPushUser(signedInUserId);
  }, [signedInUserId]);

  // Bildirim planı kişiye göre yeniden kurulur: giriş yapınca üye metinleri,
  // çıkış yapınca misafir metinleri. İzin yoksa sessizce atlanır.
  useEffect(() => {
    const id = setTimeout(() => {
      void syncNotificationPlan({
        persona: signedInUserId ? 'member' : 'guest',
        language,
        hour: reminderHour,
        minute: reminderMinute,
        daily: notificationsEnabled && reminderEnabled,
        revive: notificationsEnabled && reviveNudges,
        frequentRevive,
      });
    }, 1_200);
    return () => clearTimeout(id);
  }, [
    frequentRevive,
    language,
    notificationsEnabled,
    reminderEnabled,
    reminderHour,
    reminderMinute,
    reviveNudges,
    signedInUserId,
  ]);

  // Türkçe büyük harf dönüşümü doğru çalışsın diye belge dili senkronlanır.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
    if (i18n.language !== language) void i18n.changeLanguage(language);
  }, [language]);

  const [loaded, error] = useFonts(fontAssets);
  const hydrated = useSettingsHydrated();
  // Font isteği veya depolama takılırsa açılış ekranında kilitli kalmayı
  // önleyen emniyet.
  const [splashFallback, setSplashFallback] = useState(false);
  // İlk yerleşim tamamlanmadan splash kapatılmaz; aksi halde gri/tema
  // değiştiren bir kare görünüyordu.
  const [laidOut, setLaidOut] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setSplashFallback(true), 2_600);
    return () => clearTimeout(id);
  }, []);

  // Tema değişince yerel pencere zemini de kâğıt rengine çekilir; kök View
  // ile aynı renk olduğu için açılışta renk sıçraması olmaz.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void SystemUI.setBackgroundColorAsync(palettes[themeMode].paper).catch(() => {});
  }, [themeMode]);

  const ready = (loaded || !!error || splashFallback) && hydrated;

  // Yerel splash yalnızca ilk yerleşim tamamlanınca kapanır. Kapanıştan sonra
  // Reanimated açılış katmanı devralır; böylece gri/boş bir kare görünmez.
  useEffect(() => {
    if (laidOut) void SplashScreen.hideAsync();
  }, [laidOut]);

  // Uygulama hazır değilken açılış katmanı ekranda kalır; hazır olduğunda
  // kendi kapanış animasyonunu oynatıp `onFinish` ile kaldırılır. Güvenlik
  // zamanlayıcısı, beklenmedik bir animasyon takılmasında katmanı kalıcı
  // olarak ekranda bırakmaz.
  useEffect(() => {
    if (!splashVisible) return undefined;
    const id = setTimeout(() => setSplashVisible(false), 6_000);
    return () => clearTimeout(id);
  }, [splashVisible]);

  return (
    <GestureHandlerRootView
      style={{ flex: 1, backgroundColor: palettes[themeMode].paper }}
      onLayout={() => setLaidOut(true)}
    >
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <DesignProvider mode={themeMode}>
            <RootStack />
            {splashVisible ? (
              <GuardianSplash ready={ready} onFinish={() => setSplashVisible(false)} />
            ) : null}
            <GuestPrompt />
            <NotificationNudge />
          </DesignProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
