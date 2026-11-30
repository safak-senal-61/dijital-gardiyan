import { Platform } from 'react-native';

import { Caveat_400Regular, Caveat_600SemiBold, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { ComicNeue_400Regular, ComicNeue_400Regular_Italic, ComicNeue_700Bold } from '@expo-google-fonts/comic-neue';
import { Kalam_300Light, Kalam_400Regular, Kalam_700Bold } from '@expo-google-fonts/kalam';
import { PatrickHand_400Regular } from '@expo-google-fonts/patrick-hand';

/**
 * Dört el yazısı ailesi:
 *  - Caveat    → başlıklar (ince, hızlı kalem)
 *  - Kalam      → alt başlık ve büyük sayılar (dolgun uç)
 *  - Patrick Hand → gövde metni (en okunaklısı)
 *  - Comic Neue → etiket, sekme adı, küçük punto (temiz ama yumuşak)
 */
export const fontAssets = {
  Caveat_400Regular,
  Caveat_600SemiBold,
  Caveat_700Bold,
  Kalam_300Light,
  Kalam_400Regular,
  Kalam_700Bold,
  PatrickHand_400Regular,
  ComicNeue_400Regular,
  ComicNeue_400Regular_Italic,
  ComicNeue_700Bold,
} as const;

/**
 * Web'de fontlar `scripts/postexport.mjs` tarafından data URI olarak gömülür.
 * Aynı aile adı expo-font'un ağdan yükleyemediği yüzlerle çakıştığı için
 * (CSP `sandbox` altında istekler engelleniyor) web'de `-hd` ekli adlar kullanılır;
 * böylece tarayıcı yalnızca gömülü yüzü görür. Native'de ad değişmez.
 */
const webSuffix = Platform.OS === 'web' ? '-hd' : '';
const f = (name: string) => `${name}${webSuffix}`;

export const fontFamily = {
  display: f('Caveat_700Bold'),
  displayLight: f('Caveat_600SemiBold'),
  heading: f('Kalam_700Bold'),
  number: f('Kalam_400Regular'),
  body: f('PatrickHand_400Regular'),
  label: f('ComicNeue_700Bold'),
  caption: f('ComicNeue_400Regular'),
  captionItalic: f('ComicNeue_400Regular_Italic'),
} as const;

export type FontFamilyKey = keyof typeof fontFamily;

/** Yüklenene kadar sistem fontuna düşer; ekranlar bunu kontrol eder. */
export const fontsLoadedFlag = (loaded: boolean): boolean => loaded;
