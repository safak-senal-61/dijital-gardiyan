import { Redirect } from 'expo-router';

import { useSettingsStore } from '@/store/useSettingsStore';

export default function Index() {
  const hasOnboarded = useSettingsStore((s) => s.hasOnboarded);
  return <Redirect href={hasOnboarded ? '/home' : '/welcome'} />;
}
