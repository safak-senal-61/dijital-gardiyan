import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import i18n from '@/i18n';
import { fontAssets } from '@/design-system/fonts';
import { DesignProvider, useDesign } from '@/design-system/theme';
import { useSession } from '@/features/cloud/useSession';
import { GuestPrompt } from '@/features/auth/GuestPrompt';
import { NotificationNudge } from '@/features/notifications/NotificationNudge';
import { AnimatedSplash } from '@/features/splash/AnimatedSplash';
import { syncNotificationPlan } from '@/features/notifications/plan';
import { identifyPushUser, initOneSignal } from '@/features/notifications/push';
import { attachNotificationRouter } from '@/features/notifications/tap';
import { setShakePeekEnabled, startGuardian } from '@/features/usage/usageModule';
import { useSettingsStore } from '@/store/useSettingsStore';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000, gcTime: 5 * 60_000 },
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

  // OneSignal'ı başlat ve bildirim dokunmalarını yönlendiriciye bağla.
  // Uygulama kapalıyken gelen bildirim, açılışta ilgili ekrana götürür.
  useEffect(() => {
    initOneSignal();
    return attachNotificationRouter();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') {
      void setShakePeekEnabled(shakePeekEnabled)
        .then(() => startGuardian())
        .catch(() => {});
    }
  }, [shakePeekEnabled]);

  const signedInUserId = session.status === 'signed_in' ? session.userId : null;

  useEffect(() => {
    identifyPushUser(signedInUserId);
  }, [signedInUserId]);

  // Bildirim planı kişiye göre yeniden kurulur: giriş yapınca üye metinleri,
  // çıkış yapınca misafir metinleri. İzin yoksa sessizce atlanır.
  useEffect(() => {
    void syncNotificationPlan({
      persona: signedInUserId ? 'member' : 'guest',
      language,
      hour: reminderHour,
      minute: reminderMinute,
      daily: notificationsEnabled && reminderEnabled,
      revive: notificationsEnabled && reviveNudges,
      frequentRevive,
    });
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
  // Font isteği takılırsa açılış ekranında kilitli kalmayı önleyen emniyet.
  const [splashFallback, setSplashFallback] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setSplashFallback(true), 2600);
    return () => clearTimeout(id);
  }, []);

  // Fontlar yüklenene kadar ekranı kilitlemiyoruz: kısıtlı ortamlarda (CSP'li
  // önizleme iframe'i, bazı webview'lar) font isteği engellenebiliyor ve
  // kullanıcı boş ekranla kalıyordu. Yedek fontlarla çizip, fontlar gelince
  // yeniden çiziyoruz.
  useEffect(() => {
    if (loaded || error || splashFallback) void SplashScreen.hideAsync();
  }, [error, loaded, splashFallback]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <DesignProvider mode={themeMode}>
            <RootStack />
            <GuestPrompt />
            <NotificationNudge />
            <AnimatedSplash active={loaded || Boolean(error) || splashFallback} />
          </DesignProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
