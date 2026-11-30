import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { SketchTabBar } from '@/components/hand-drawn';

import { useTabItems } from './tabItems';

/**
 * Sekmelerin dışında açılan tam ekran sayfalarda (raporlar gibi) alt gezinmeyi
 * kaybetmemek için sabit sekme çubuğu. Seçim yapılınca yığın kapanır ve ilgili
 * sekme açılır.
 */
export function TabBarOverlay({ activeKey = '' }: { activeKey?: string }) {
  const items = useTabItems();
  const router = useRouter();

  return (
    <View style={styles.host} pointerEvents="box-none">
      <SketchTabBar
        items={items}
        activeKey={activeKey}
        onSelect={(key) => router.replace(`/(tabs)/${key}` as never)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 40, elevation: 12 },
});
