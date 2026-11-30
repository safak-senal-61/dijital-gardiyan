import React, { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { artSource, type ArtName } from '@/assets/illustrations/art';

export type IllustrationName = ArtName;

export type IllustrationProps = {
  name: IllustrationName;
  /** Kare kenar; varsayılan 200 (tasarım ızgarası). */
  size?: number;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * `scripts/make-art.mjs` ile üretilen elle çizilmiş SVG sahneleri.
 * Dosyalar `src/assets/{illustrations,doodles}` altında gerçek .svg olarak durur;
 * kayıt dosyası aynı kaynağı React Native'e taşır, böylece PNG yok ve her
 * yoğunlukta net kalır.
 */
function IllustrationImpl({ name, size = 200, opacity = 1, style }: IllustrationProps) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <SvgXml xml={artSource[name]} width={size} height={size} opacity={opacity} />
    </View>
  );
}

export const Illustration = memo(IllustrationImpl);
