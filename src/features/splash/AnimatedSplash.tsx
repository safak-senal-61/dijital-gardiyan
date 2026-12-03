import { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { useMotionLevel } from '@/design-system/useMotion';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/**
 * Açılış ekranı.
 *
 * Kurallar:
 *  - Ekranı tamamen kaplar; hiçbir cihazda kenarda boşluk/kırpma olmaz.
 *  - Arka plan, cihazın en-boy oranına göre seçilen üretilmiş kâğıt dokusudur
 *    (cover). Böylece çentik, delikli ekran ve tablet oranlarında da düzgün durur.
 *  - Kullanıcının görseli kırpılmadan, oranı korunarak ortada durur (contain).
 *  - Logo veya yazı yok.
 *  - Hareket "kapalı" ise animasyon hiç kurulmaz; görsel sabit durur ve kısa
 *    bir sönümle kapanır.
 */

const ART_SOURCE = require('../../../assets/splash-source.jpg');

const BACKGROUNDS = {
  short: require('../../../assets/splash/bg-9x16.jpg'),
  mid: require('../../../assets/splash/bg-9x18_5.jpg'),
  common: require('../../../assets/splash/bg-9x19_5.jpg'),
  tall: require('../../../assets/splash/bg-9x21.jpg'),
  tablet: require('../../../assets/splash/bg-3x4.jpg'),
} as const;

/** Görselin kendi en-boy oranı (genişlik / yükseklik). */
const ART_RATIO = 426 / 923;

const GLIDE_MS = 2200;
const HOLD_MS = 1500;
const EXIT_MS = 420;

function pickBackground(width: number, height: number) {
  const ratio = height / Math.max(1, width);
  if (ratio < 1.2) return BACKGROUNDS.tablet;
  if (ratio >= 2.05) return BACKGROUNDS.tall;
  if (ratio >= 1.95) return BACKGROUNDS.common;
  if (ratio >= 1.72) return BACKGROUNDS.mid;
  return BACKGROUNDS.short;
}

type Props = {
  /** Yerel splash kapandığında (fontlar hazır olduğunda) true olur. */
  active?: boolean;
  /** Açılış animasyonu tamamlandığında çağrılır. */
  onFinish?: () => void;
};

export function AnimatedSplash({ active = true, onFinish }: Props) {
  const [done, setDone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const motionLevel = useMotionLevel();
  const { width, height } = useWindowDimensions();

  const zoom = useSharedValue(1);
  const float = useSharedValue(0);
  const artIn = useSharedValue(0);
  const exit = useSharedValue(1);

  // Kullanıcının görseli: oranı korunur, ekranın %86'sından veya mevcut
  // yüksekliğin %74'ünden büyük olmaz. Böylece hiçbir cihazda kırpılmaz.
  const artSize = useMemo(() => {
    const maxW = Math.max(180, width * 0.86);
    const maxH = Math.max(240, height * 0.74);
    let w = maxW;
    let h = w / ART_RATIO;
    if (h > maxH) {
      h = maxH;
      w = h * ART_RATIO;
    }
    return { width: Math.round(w), height: Math.round(h) };
  }, [height, width]);

  const background = useMemo(() => pickBackground(width, height), [height, width]);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setReduceMotion(value);
      })
      .catch(() => {
        if (alive) setReduceMotion(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!active || reduceMotion === null || done) return undefined;

    // Hareket kapalı: hiç animasyon kurma, sadece kısa bir sönümle kapat.
    if (motionLevel === 'off') {
      const timer = setTimeout(() => setDone(true), 260);
      return () => clearTimeout(timer);
    }

    const fade = () => {
      exit.value = withTiming(0, { duration: EXIT_MS, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) runOnJS(setDone)(true);
      });
    };

    if (reduceMotion || motionLevel === 'soft') {
      artIn.value = withTiming(1, { duration: 180 });
      const timer = setTimeout(fade, 640);
      return () => {
        clearTimeout(timer);
        cancelAnimation(exit);
      };
    }

    // Görsel yumuşakça belirir, çok hafif nefes alır. Taşma olmadığı için
    // kenarlarda titreme/kırpışma görünmez.
    artIn.value = withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) });
    zoom.value = withTiming(1.025, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    float.value = withTiming(-5, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });

    const timer = setTimeout(fade, HOLD_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(exit);
      cancelAnimation(zoom);
      cancelAnimation(float);
    };
  }, [active, artIn, done, exit, float, motionLevel, reduceMotion, zoom]);

  useEffect(() => {
    if (!done) return;
    onFinish?.();
  }, [done, onFinish]);

  const artStyle = useAnimatedStyle(() => ({
    opacity: artIn.value,
    transform: [{ translateY: float.value }, { scale: zoom.value }],
  }));

  if (Platform.OS === 'web' || done) return null;

  return (
    <Animated.View style={[styles.root, { opacity: exit }]} pointerEvents="auto">
      <Image source={background} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
      <View style={styles.center}>
        <Animated.View style={[{ width: artSize.width, height: artSize.height }, artStyle]}>
          <Image
            source={ART_SOURCE}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            fadeDuration={0}
          />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#FAF4E9',
    overflow: 'hidden',
    zIndex: 999,
    elevation: 999,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
});
