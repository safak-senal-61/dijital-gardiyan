import React, { memo, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useEnter } from '@/design-system/motion';
import { useDesign } from '@/design-system/theme';

import { SketchCard } from './SketchCard';
import { SketchIcon } from './SketchIcon';

export type SketchModalProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children?: ReactNode;
  footer?: ReactNode;
  seed?: number;
};

/** Ortada açılan kâğıt kart. Arka plana dokunmak kapatır. */
function SketchModalImpl({ visible, onClose, title, children, footer, seed = 71 }: SketchModalProps) {
  const design = useDesign();
  const enter = useEnter(visible, 'center');

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: design.colors.ink, opacity: 0.35 }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Kapat"
        />
        <Animated.View style={[styles.center, enter]} pointerEvents="box-none">
          <View style={styles.cardWrap}>
            <SketchCard seed={seed} tone="plain" padding={20} rotate={-0.4}>
              <View style={styles.header}>
                <Text style={[design.type.title, { color: design.colors.ink, fontSize: 28, flex: 1 }]}>
                  {title ?? ''}
                </Text>
                <Pressable
                  onPress={onClose}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Kapat"
                  style={styles.closeHit}
                >
                  <SketchIcon name="close" size={22} color={design.colors.inkSoft} />
                </Pressable>
              </View>
              <View style={styles.body}>{children}</View>
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </SketchCard>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  closeHit: { width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  root: { flex: 1, justifyContent: 'center' },
  center: { paddingHorizontal: 20 },
  cardWrap: { width: '100%' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { marginTop: 10 },
  footer: { marginTop: 16, gap: 8 },
});

export const SketchModal = memo(SketchModalImpl);
