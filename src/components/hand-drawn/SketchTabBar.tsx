import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { squiggle, tornEdge } from '@/design-system/pencil';
import { haptic, springs } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';
import { useMeasured } from '@/design-system/useMeasured';

import { SketchIcon, type SketchIconName } from './SketchIcon';

export type TabItem = {
  key: string;
  label: string;
  icon: SketchIconName;
};

export type SketchTabBarProps = {
  items: readonly TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  /** Sekme üstünde küçük uyarı noktası */
  badges?: Record<string, boolean>;
};

type ItemProps = {
  item: TabItem;
  active: boolean;
  badge: boolean;
  onPress: () => void;
};

function TabButton({ item, active, badge, onPress }: ItemProps) {
  const design = useDesign();
  const lift = useSharedValue(active ? -2 : 0);
  const draw = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    lift.value = withSpring(active ? -2.5 : 0, springs.press);
    draw.value = withSpring(active ? 1 : 0, springs.float);
  }, [active, draw, lift]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }, { scale: active ? 1.04 : 1 }],
  }));

  const markStyle = useAnimatedStyle(() => ({
    opacity: draw.value,
    transform: [{ scaleX: draw.value }],
  }));

  const width = Math.max(34, item.label.length * 6.4);

  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
      style={styles.tab}
    >
      <Animated.View style={[styles.tabInner, iconStyle]}>
        <SketchIcon
          name={item.icon}
          size={24}
          color={active ? design.colors.ink : design.colors.inkSoft}
          strokeWidth={active ? 2 : 1.6}
        />
        {badge ? <View style={[styles.dot, { backgroundColor: design.colors.danger }]} /> : null}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          design.type.label,
          { fontSize: 10.5, letterSpacing: 0.3, color: active ? design.colors.ink : design.colors.inkSoft },
        ]}
      >
        {item.label}
      </Text>
      <Animated.View style={[styles.mark, markStyle]}>
        <Svg width={width} height={7}>
          <Path
            d={squiggle(width, item.key.length * 13, 1.6)}
            stroke={design.colors.accent}
            strokeWidth={2}
            fill="none"
            strokeLinecap="round"
            transform="translate(0 3)"
          />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}

/** Alt sekme çubuğu: yırtık üst kenarlı kâğıt şerit. */
function SketchTabBarImpl({ items, activeKey, onSelect, badges }: SketchTabBarProps) {
  const design = useDesign();
  const insets = useSafeAreaInsets();
  const { size, onLayout } = useMeasured();

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.wrap,
        {
          backgroundColor: design.colors.card,
          paddingBottom: Math.max(insets.bottom, 8),
          borderTopColor: design.colors.inkSoft,
        },
      ]}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={10} style={styles.tear} pointerEvents="none">
          <Path d={tornEdge(size.width, 4, 77)} fill={design.colors.card} />
        </Svg>
      ) : null}
      <View style={styles.row}>
        {items.map((item) => (
          <TabButton
            key={item.key}
            item={item}
            active={item.key === activeKey}
            badge={Boolean(badges?.[item.key])}
            onPress={() => onSelect(item.key)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 8, borderTopWidth: 1.5, opacity: 1 },
  tear: { position: 'absolute', top: -6, left: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 4 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, minHeight: 54 },
  tabInner: { alignItems: 'center', justifyContent: 'center', height: 28 },
  dot: { position: 'absolute', top: -1, right: 2, width: 6, height: 6, borderRadius: 3 },
  mark: { height: 7, marginTop: 1, alignItems: 'center' },
});

export const SketchTabBar = memo(SketchTabBarImpl);
