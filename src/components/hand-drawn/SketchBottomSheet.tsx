import React, { memo, useCallback, useEffect, type ReactNode } from 'react';
import { Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { tornEdge } from '@/design-system/pencil';
import { springs } from '@/design-system/motion';
import { useMotionLevel } from '@/design-system/useMotion';
import { useDesign } from '@/design-system/theme';

export type SketchBottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children?: ReactNode;
  /** Kapatma eşiği (piksel) */
  dismissAt?: number;
};

/**
 * Aşağıdan gelen kâğıt: tutamaçtan sürüklenir, eşiği geçince kapanır.
 * Jest tanıma ve dönüşüm UI thread'inde; JS'e yalnızca kapanış kararı geçer.
 */
function SketchBottomSheetImpl({ visible, onClose, title, children, dismissAt = 120 }: SketchBottomSheetProps) {
  const design = useDesign();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const translateY = useSharedValue(height);
  const start = useSharedValue(0);
  const level = useMotionLevel();

  useEffect(() => {
    if (level === 'off') {
      translateY.value = visible ? 0 : height;
      return;
    }
    translateY.value = visible ? withSpring(0, springs.float) : withTiming(height, { duration: 220 });
  }, [height, level, translateY, visible]);

  const close = useCallback(() => onClose(), [onClose]);

  const pan = Gesture.Pan()
    .onStart(() => {
      start.value = translateY.value;
    })
    .onUpdate((event) => {
      translateY.value = Math.max(0, start.value + event.translationY);
    })
    .onEnd(() => {
      if (translateY.value > dismissAt) {
        translateY.value = withTiming(height, { duration: 200 });
        runOnJS(close)();
      } else {
        translateY.value = withSpring(0, springs.float);
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: translateY.value >= height ? 0 : 1 - Math.min(1, translateY.value / height),
  }));

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: design.colors.ink }, { opacity: 0.3 }, backdropStyle]}
          pointerEvents="none"
        />
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: design.colors.card, paddingBottom: Math.max(insets.bottom, 20) },
            sheetStyle,
          ]}
        >
          <Svg width="100%" height={12} style={styles.tear} pointerEvents="none">
            <Path d={tornEdge(420, 5, 83)} fill={design.colors.card} />
          </Svg>

          <GestureDetector gesture={pan}>
            <View style={styles.grabArea}>
              <View style={[styles.handle, { backgroundColor: design.colors.inkFaint }]} />
            </View>
          </GestureDetector>

          {title ? (
            <Text style={[design.type.title, styles.title, { color: design.colors.ink }]}>{title}</Text>
          ) : null}

          <View style={styles.content}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 6,
    minHeight: 160,
  },
  tear: { position: 'absolute', top: -9, left: 0 },
  grabArea: { paddingVertical: 10, alignItems: 'center' },
  handle: { width: 46, height: 5, borderRadius: 3 },
  title: { fontSize: 28, marginBottom: 6 },
  content: { paddingTop: 2 },
});

export const SketchBottomSheet = memo(SketchBottomSheetImpl);
