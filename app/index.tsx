import { Redirect } from 'expo-router';

import { useSettingsHydrated, useSettingsStore } from '@/store/useSettingsStore';

export default function Index() {
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  const hydrated = useSettingsHydrated();
  // Ayarlar diskten okunmadan yönlendirme yapılmaz: açılışta yanlış ekran
  // (welcome → home sıçraması) görünmesin. Splash bu sırada açık kalır.
  if (!hydrated) return null;
  return <Redirect href={hasOnboarded ? '/home' : '/welcome'} />;
}
