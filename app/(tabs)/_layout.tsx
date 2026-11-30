import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTabItems } from '@/components/layout/tabItems';
import { SketchTabBar } from '@/components/hand-drawn';

export default function TabsLayout() {
  const items = useTabItems();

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
  host: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 40, elevation: 12 },
});
