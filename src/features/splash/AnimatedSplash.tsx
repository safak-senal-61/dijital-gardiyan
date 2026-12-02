import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Platform, StyleSheet, useWindowDimensions } from 'react-native';

import { useMotionLevel } from '@/design-system/useMotion';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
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

const ART_SOURCE = require('../../../assets/splash-mark.png');

// Native splash "cover" ile basılıyor: görselin ekranda kapladığı genişlik
// ekranın en-boy oranına göre değişiyor. İşaretin native görünümle aynı
// boyutta devam etmesi için oranlar burada yeniden hesaplanıyor.
const ART_IMAGE_ASPECT = 1242 / 2688; // splash-full.png
const ART_INSET_RATIO = 406 / 1242; // işaretin görsel genişliğine oranı
const ART_ASPECT = 406 / 516; // işaretin kendi en-boy oranı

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
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [done, setDone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const motionLevel = useMotionLevel();

  const zoom = useSharedValue(1);
  const float = useSharedValue(0);
  const glow = useSharedValue(0.22);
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
    zoom.value = withTiming(1.055, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    float.value = withTiming(-10, { duration: GLIDE_MS, easing: Easing.inOut(Easing.quad) });
    glow.value = withSequence(
      withTiming(0.46, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
      withTiming(0.3, { duration: 1050, easing: Easing.inOut(Easing.quad) }),
    );

    const timer = setTimeout(fade, EXIT_DELAY_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimation(exit);
      cancelAnimation(zoom);
      cancelAnimation(float);
      cancelAnimation(glow);
    };
  }, [active, done, motionLevel, reduceMotion, zoom, float, glow, exit]);

  useEffect(() => {
    if (!done) return;
    onFinish?.();
  }, [done, onFinish]);

  const artStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: float.value }, { scale: zoom.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  // "cover" ölçeği: görselin ekranda kaç piksel genişliğe yayıldığı.
  const coverWidth = Math.max(screenW, screenH / ART_IMAGE_ASPECT);
  const artWidth = Math.round(coverWidth * ART_INSET_RATIO);
  const artHeight = Math.round(artWidth / ART_ASPECT);
  const glowSize = Math.round(Math.min(screenW, screenH) * 0.62);

  if (Platform.OS === 'web' || done) return null;

  return (
    <Animated.View style={[styles.root, { opacity: exit }]} pointerEvents="auto">
      <Animated.View style={[styles.glow, { width: glowSize, height: glowSize, borderRadius: glowSize / 2 }, glowStyle]} />
      <Animated.View
        style={[styles.art, { width: artWidth, height: artHeight }, artStyle]}
      >
        <Image source={ART_SOURCE} style={styles.image} resizeMode="contain" />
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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FBF6F0',
    zIndex: 999,
    elevation: 999,
  },
  glow: {
    position: 'absolute',
    backgroundColor: '#D8E9F3',
  },
  art: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
