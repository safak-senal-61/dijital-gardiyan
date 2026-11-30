import { Tabs } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchTabBar, type TabItem } from '@/components/hand-drawn';

const icons = {
  home: 'home',
  usage: 'chart',
  focus: 'target',
  challenges: 'trophy',
  profile: 'user',
} as const;

export default function TabsLayout() {
  const { t } = useTranslation();

  const items = useMemo<TabItem[]>(
    () => [
      { key: 'home', label: t('tabs.home'), icon: icons.home },
      { key: 'usage', label: t('tabs.usage'), icon: icons.usage },
      { key: 'focus', label: t('tabs.focus'), icon: icons.focus },
      { key: 'challenges', label: t('tabs.challenges'), icon: icons.challenges },
      { key: 'profile', label: t('tabs.profile'), icon: icons.profile },
    ],
    [t],
  );

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
      tabBar={({ state, navigateToTab }) => (
        <View style={styles.host} pointerEvents="box-none">
          <SketchTabBar
            items={items}
            activeKey={state.routes[state.index]?.name ?? 'home'}
            onSelect={(key) => {
              const route = state.routes.find((r) => r.name === key);
              if (route && route.key !== state.routes[state.index]?.key) navigateToTab(route.key);
            }}
          />
        </View>
      )}
    >
      <Tabs.Screen name="home" />
      <Tabs.Screen name="usage" />
      <Tabs.Screen name="focus" />
      <Tabs.Screen name="challenges" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
