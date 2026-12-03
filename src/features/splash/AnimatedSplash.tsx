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
 *  - Ekranı kenardan kenara kaplar. Görsel, cihazın en-boy oranına en yakın
 *    olarak üretilmiş sürümden seçilir; `cover` ile hiçbir yerde boşluk kalmaz.
 *  - Kullanıcının çizimi kırpılmaz: her görsel, çizimin tamamı sığdırılıp
 *    kenarları aynı çizimin bulanık devamıyla doldurularak üretildi.
 *  - Logo veya yazı yok.
 *  - Hareket "kapalı" ise animasyon hiç kurulmaz; görsel sabit durur ve kısa
 *    bir sönümle kapanır.
 */

const SOURCES = [
  { ratio: 16 / 9, source: require('../../../assets/splash/splash-9x16.jpg') },
  { ratio: 18.5 / 9, source: require('../../../assets/splash/splash-9x18_5.jpg') },
  { ratio: 19.5 / 9, source: require('../../../assets/splash/splash-9x19_5.jpg') },
  { ratio: 20 / 9, source: require('../../../assets/splash/splash-9x20.jpg') },
  { ratio: 21 / 9, source: require('../../../assets/splash/splash-9x21.jpg') },
  { ratio: 4 / 3, source: require('../../../assets/splash/splash-3x4.jpg') },
] as const;

const GLIDE_MS = 2200;
const HOLD_MS = 1400;
const EXIT_MS = 460;

function pickSource(width: number, height: number) {
  const ratio = height / Math.max(1, width);
  let best = SOURCES[0];
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const entry of SOURCES) {
    const delta = Math.abs(entry.ratio - ratio);
    if (delta < bestDelta) {
      best = entry;
      bestDelta = delta;
    }
  }
  return best.source;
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
  const exit = useSharedValue(1);

  const source = useMemo(() => pickSource(width, height), [height, width]);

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

    const fade = () => {
      exit.value = withTiming(0, { duration: EXIT_MS, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) runOnJS(setDone)(true);
      });
    };

    // Hareket kapalı: hiç animasyon kurma, sadece kısa bir sönümle kapat.
    if (motionLevel === 'off') {
      const timer = setTimeout(fade, 420);
      return () => {
        clearTimeout(timer);
        cancelAnimation(exit);
      };
    }

    if (reduceMotion || motionLevel === 'soft') {
      const timer = setTimeout(fade, 700);
      return () => {
        clearTimeout(timer);
        cancelAnimation(exit);
      };
    }

    // Çok hafif nefes: görsel kırpılmadığı için kenarlarda titreme görünmez.
    zoom.value = withTiming(1.03, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    const timer = setTimeout(fade, HOLD_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(exit);
      cancelAnimation(zoom);
    };
  }, [active, done, exit, motionLevel, reduceMotion, zoom]);

  useEffect(() => {
    if (!done) return;
    onFinish?.();
  }, [done, onFinish]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: zoom.value }],
  }));

  if (Platform.OS === 'web' || done) return null;

  return (
    <Animated.View style={[styles.root, { opacity: exit }]} pointerEvents="auto">
      <View style={styles.clip}>
        <Animated.View style={[StyleSheet.absoluteFill, imageStyle]}>
          <Image source={source} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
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
    zIndex: 999,
    elevation: 999,
  },
  clip: {
    flex: 1,
    overflow: 'hidden',
  },
});
