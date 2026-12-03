import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Platform, StyleSheet } from 'react-native';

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
 * Açılış animasyonu (splash).
 *
 * Yerel splash ekranı yalnızca sabit bir görsel gösterebiliyor (Android 12+
 * sistem splash'i animasyonu desteklemiyor). Bu yüzden native splash
 * kapandığı anda, aynı görseli aynı boyutta ve aynı konumda çizen bir katman
 * devralıyor: geçiş fark edilmiyor, ardından görsel nefes alır gibi büyüyüp
 * hafifçe yukarı süzülüyor, arkasındaki yumuşak halka ışıması eşlik ediyor ve
 * katman yumuşakça kaybolup uygulamaya yerini bırakıyor.
 *
 * Aynı animasyonu birebir oynatmak için (GIF/Lottie) `ART_SOURCE` sabitini
 * animasyonlu dosyayla değiştirmek yeterli; zaman çizelgesi aynı kalır.
 */

const ART_SOURCE = require('../../../assets/splash-animated.jpg');

const GLIDE_MS = 2100;
const EXIT_MS = 460;
const EXIT_DELAY_MS = 1500;

type Props = {
  /**
   * Yerel splash kapandığında (fontlar hazır olduğunda) true olur. O ana kadar
   * görsel sabit durur: geçiş sırasında animasyon yarıda kalmış görünmez.
   */
  active?: boolean;
  /** Açılış animasyonu tamamlandığında çağrılır. */
  onFinish?: () => void;
};

export function AnimatedSplash({ active = true, onFinish }: Props) {
  const [done, setDone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const motionLevel = useMotionLevel();

  const zoom = useSharedValue(1);
  const float = useSharedValue(0);
  const exit = useSharedValue(1);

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
    if (!active || reduceMotion === null) return undefined;
    if (done) return undefined;

    // Ayarlardan hareket kapatıldıysa açılış animasyonu hiç oynamaz.
    if (motionLevel === 'off') {
      setDone(true);
      return undefined;
    }

    const fade = () => {
      exit.value = withTiming(0, { duration: EXIT_MS, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) runOnJS(setDone)(true);
      });
    };

    // Hareket azaltma açıksa sadece kısa bir bekleme + sönüm.
    if (reduceMotion || motionLevel === 'soft') {
      const timer = setTimeout(fade, 420);
      return () => {
        clearTimeout(timer);
        cancelAnimation(exit);
      };
    }

    // Nefes alan görsel: hafif büyüme + yukarı süzülme + ışıma nabzı.
    // Tam ekran görsel çok hafif nefes alır: kırpma kenarları oynamasın diye
    // büyütme küçük tutuluyor.
    zoom.value = withTiming(1.04, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    float.value = withTiming(-4, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });

    const timer = setTimeout(fade, EXIT_DELAY_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(exit);
      cancelAnimation(zoom);
      cancelAnimation(float);
    };
  }, [active, done, motionLevel, reduceMotion, zoom, float, exit]);

  useEffect(() => {
    if (!done) return;
    onFinish?.();
  }, [done, onFinish]);

  const artStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: float.value }, { scale: zoom.value }],
  }));

  if (Platform.OS === 'web' || done) return null;

  return (
    <Animated.View style={[styles.root, { opacity: exit }]} pointerEvents="auto">
      <Animated.View style={[styles.fill, artStyle]}>
        <Image source={ART_SOURCE} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
      </Animated.View>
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
    backgroundColor: '#FBF6F0',
    overflow: 'hidden',
    zIndex: 999,
    elevation: 999,
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
