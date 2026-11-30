import { memo } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { aiArt, type AiArtName } from '@/assets/illustrations/ai';

type Props = {
  name: AiArtName;
  /** Kenar uzunluğu (kare kutu); görsel oranı koruyarak sığar. */
  size?: number;
  opacity?: number;
  style?: StyleProp<ImageStyle>;
  /** Ekran okuyucu için açıklama; boş bırakılırsa dekoratif sayılır. */
  accessibilityLabel?: string;
};

/**
 * Yapay zekâ ile üretilmiş sahne illüstrasyonu.
 * `Illustration` (SVG) ile aynı arayüzü kullanır, sadece kaynak farklıdır.
 */
function AiArtBase({ name, size = 160, opacity = 1, style, accessibilityLabel }: Props) {
  return (
    <Image
      source={aiArt[name]}
      resizeMode="contain"
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[{ width: size, height: size, opacity }, style]}
    />
  );
}

export const AiArt = memo(AiArtBase);
