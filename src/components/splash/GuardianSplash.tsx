import React, { useEffect, useRef } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { useDesign } from '@/design-system/theme';
import { useMotionLevel } from '@/design-system/useMotion';

type Props = {
  /** Uygulama (font + ayarlar) hazır olduğunda kapanış animasyonu başlar. */
  ready: boolean;
  onFinish: () => void;
};

/**
 * Yerel splash kapandıktan sonra görünen, Reanimated ile çizilen açılış katmanı.
 *
 * Tasarım diliyle aynı kâğıt/pastel paleti kullanır; uygulama ekranlarının
 * üzerine absolute yerleşir, hiçbir ekranın ölçüsünü veya davranışını değiştirmez.
 * Hareket kapalıysa animasyon kurulmaz; katman yalnızca hazır olana kadar durur.
 */
export function GuardianSplash({ ready, onFinish }: Props) {
  const design = useDesign();
  const motion = useMotionLevel();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const animate = motion !== 'off';
  const onFinishRef = useRef(onFinish);
  const finishedRef = useRef(false);

  onFinishRef.current = onFinish;

  const intro = useSharedValue(animate ? 0 : 1);
  const title = useSharedValue(animate ? 0 : 1);
  const line = useSharedValue(animate ? 0 : 1);
  const float = useSharedValue(0);
  const glow = useSharedValue(0);
  const exit = useSharedValue(1);

  useEffect(() => {
    if (!animate) {
      intro.value = 1;
      title.value = 1;
      line.value = 1;
      return undefined;
    }

    intro.value = withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) });
    title.value = withDelay(160, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
    line.value = withDelay(420, withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }));
    float.value = withRepeat(
      withTiming(1, { duration: 2_300, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    glow.value = withRepeat(
      withTiming(1, { duration: 1_800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );

    return () => {
      cancelAnimation(intro);
      cancelAnimation(title);
      cancelAnimation(line);
      cancelAnimation(float);
      cancelAnimation(glow);
    };
  }, [animate, float, glow, intro, line, title]);

  useEffect(() => {
    if (!ready || finishedRef.current) return undefined;

    const hold = animate ? 620 : 220;
    const exitDuration = animate ? 360 : 0;
    let finishTimer: ReturnType<typeof setTimeout> | undefined;

    const hideTimer = setTimeout(() => {
      if (finishedRef.current) return;
      if (!animate) {
        finishedRef.current = true;
        onFinishRef.current();
        return;
      }
      exit.value = withTiming(0, { duration: exitDuration, easing: Easing.in(Easing.cubic) });
      finishTimer = setTimeout(() => {
        if (finishedRef.current) return;
        finishedRef.current = true;
        onFinishRef.current();
      }, exitDuration + 40);
    }, hold);

    return () => {
      clearTimeout(hideTimer);
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [animate, exit, ready]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: exit.value }));
  const artStyle = useAnimatedStyle(() => ({
    opacity: intro.value,
    transform: [
      { translateY: (1 - intro.value) * 22 },
      { scale: 0.84 + intro.value * 0.16 },
    ],
  }));
  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (float.value - 0.5) * 10 }, { rotate: '1.5deg' }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: title.value,
    transform: [{ translateY: (1 - title.value) * 12 }],
  }));
  const lineStyle = useAnimatedStyle(() => ({
    opacity: line.value,
    transform: [{ scaleX: line.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.16 + glow.value * 0.13,
    transform: [{ scale: 0.94 + glow.value * 0.08 }],
  }));

  const artSize = Math.min(Math.max(width * 0.43, 156), 198);
  const orb = Math.min(width * 0.62, 280);

  return (
    <Animated.View
      accessibilityLabel={t('common.appName')}
      accessibilityRole="summary"
      style={[styles.root, { backgroundColor: design.colors.paper }, rootStyle]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            styles.orb,
            {
              width: orb,
              height: orb,
              borderRadius: orb / 2,
              backgroundColor: design.colors.lavender,
              top: -orb * 0.22,
              right: -orb * 0.32,
            },
            glowStyle,
          ]}
        />
        <Animated.View
          style={[
            styles.orb,
            {
              width: orb * 0.62,
              height: orb * 0.62,
              borderRadius: orb,
              backgroundColor: design.colors.mint,
              bottom: -orb * 0.18,
              left: -orb * 0.24,
            },
            glowStyle,
          ]}
        />
        <View
          style={[
            styles.speck,
            {
              width: 9,
              height: 9,
              backgroundColor: design.colors.butter,
              top: height * 0.19,
              left: width * 0.14,
            },
          ]}
        />
        <View
          style={[
            styles.speck,
            {
              width: 6,
              height: 6,
              backgroundColor: design.colors.accent,
              top: height * 0.28,
              right: width * 0.14,
            },
          ]}
        />
        <View
          style={[
            styles.speck,
            {
              width: 5,
              height: 5,
              backgroundColor: design.colors.blush,
              bottom: height * 0.24,
              right: width * 0.2,
            },
          ]}
        />
      </View>

      <View style={styles.center}>
        <Animated.View style={[styles.artWrap, artStyle, floatStyle]}>
          <Animated.View
            style={[
              styles.halo,
              {
                width: artSize * 1.18,
                height: artSize * 1.18,
                borderRadius: artSize,
                borderColor: design.colors.accentSoft,
                backgroundColor: design.isDark ? design.colors.cardAlt : design.colors.card,
              },
              glowStyle,
            ]}
          />
          <View
            style={[
              styles.artCard,
              {
                width: artSize,
                height: artSize,
                borderColor: design.colors.ink,
                backgroundColor: design.colors.card,
              },
            ]}
          >
            <Image
              source={require('../../../assets/splash-mark.png')}
              style={{ width: artSize, height: artSize }}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          </View>
          <View
            style={[
              styles.star,
              {
                width: 15,
                height: 15,
                backgroundColor: design.colors.butter,
                borderColor: design.colors.ink,
                top: -8,
                right: artSize * 0.18,
              },
            ]}
          />
        </Animated.View>

        <Animated.View style={[styles.wordmark, titleStyle]}>
          <Text style={[design.type.display, styles.title, { color: design.colors.ink }]}>
            {t('common.appName')}
          </Text>
          <Animated.View
            style={[
              styles.underline,
              { backgroundColor: design.colors.accent },
              lineStyle,
            ]}
          />
          <Text style={[design.type.body, styles.tagline, { color: design.colors.inkSoft }]}>
            {t('common.slogan')}
          </Text>
        </Animated.View>

        <View style={styles.loadingRow}>
          {[0, 1, 2].map((index) => (
            <Animated.View
              key={index}
              style={[
                styles.dot,
                {
                  backgroundColor: index === 0 ? design.colors.accent : design.colors.inkFaint,
                  opacity: index === 0 ? 0.95 : 0.55,
                },
              ]}
            />
          ))}
        </View>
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
    zIndex: 999,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  orb: { position: 'absolute' },
  speck: { position: 'absolute', borderRadius: 99, opacity: 0.8 },
  artWrap: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', borderWidth: 2 },
  artCard: {
    borderWidth: 3,
    borderRadius: 34,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  star: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: 3,
    transform: [{ rotate: '20deg' }],
  },
  wordmark: { alignItems: 'center', marginTop: 27 },
  title: {
    fontSize: 46,
    lineHeight: 50,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  underline: {
    width: 74,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
    marginBottom: 12,
  },
  tagline: {
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 30,
  },
  dot: { width: 7, height: 7, borderRadius: 99 },
});
