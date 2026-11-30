import type { ImageSourcePropType } from 'react-native';

/**
 * Yapay zekâ ile üretilen, elle çizilmiş pastel boya tarzındaki büyük
 * illüstrasyonlar. Küçük ikonlar için SVG seti (`art.ts`) kullanılır; buradakiler
 * yalnızca sahne görseli olarak, 720 px'e küçültülmüş ve palet daraltılmış PNG'dir
 * (her biri 60–90 KB).
 */
export const aiArt = {
  'ai-guardian': require('./ai-guardian.png'),
  'ai-focus': require('./ai-focus.png'),
  'ai-challenge': require('./ai-challenge.png'),
} as const satisfies Record<string, ImageSourcePropType>;

export type AiArtName = keyof typeof aiArt;
