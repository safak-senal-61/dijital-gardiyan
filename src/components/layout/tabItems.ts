import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { TabItem } from '@/components/hand-drawn';

const icons = {
  home: 'home',
  usage: 'chart',
  focus: 'target',
  challenges: 'trophy',
  profile: 'user',
} as const;

/** Beş sekmenin etiketleri tek yerde: hem sekme çubuğu hem kalıcı alt bar. */
export function useTabItems(): TabItem[] {
  const { t } = useTranslation();
  return useMemo<TabItem[]>(
    () => [
      { key: 'home', label: t('tabs.home'), icon: icons.home },
      { key: 'usage', label: t('tabs.usage'), icon: icons.usage },
      { key: 'focus', label: t('tabs.focus'), icon: icons.focus },
      { key: 'challenges', label: t('tabs.challenges'), icon: icons.challenges },
      { key: 'profile', label: t('tabs.profile'), icon: icons.profile },
    ],
    [t],
  );
}
