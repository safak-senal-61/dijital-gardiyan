import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon } from '@/components/hand-drawn';
import { useDesign } from '@/design-system/theme';
import { useMotionSpec } from '@/design-system/useMotion';
import { useSession } from '@/features/cloud/useSession';
import { BANNER_COOLDOWN_MS, useGuestStore } from '@/store/useGuestStore';

const SLIDES = [
  { title: 'guest.banner1Title', body: 'guest.banner1Body' },
  { title: 'guest.banner2Title', body: 'guest.banner2Body' },
  { title: 'guest.banner3Title', body: 'guest.banner3Body' },
] as const;

/**
 * Giriş yapmamış kullanıcıya ana ekranın en üstünde görünen, kendi kendine
 * dönen ince şerit. Kapatılırsa 12 saat boyunca geri gelir; giriş yapılınca
 * tamamen kaybolur.
 */
export function GuestBanner() {
  const design = useDesign();
  const motion = useMotionSpec();
  const { t } = useTranslation();
  const session = useSession();
  const bannerDismissedAt = useGuestStore((s) => s.bannerDismissedAt);
  const dismissBanner = useGuestStore((s) => s.dismissBanner);
  const [index, setIndex] = useState(0);

  const signedOut = session.status === 'signed_out';
  const hidden = signedOut && Date.now() - bannerDismissedAt < BANNER_COOLDOWN_MS;

  useEffect(() => {
    if (!signedOut) return;
    const id = setInterval(() => setIndex((n) => (n + 1) % SLIDES.length), 7000);
    return () => clearInterval(id);
  }, [signedOut]);

  if (!signedOut || hidden) return null;

  const slide = SLIDES[index] ?? SLIDES[0];

  return (
    <SketchCard tone="sky" padding={12} radius={16} seed={611} rotate={-0.3} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: design.colors.card }]}>
          <SketchIcon name="user" size={18} color={design.colors.ink} strokeWidth={1.8} />
        </View>
        <Animated.View
          key={index}
          entering={motion.level === 'off' ? undefined : FadeIn.duration(motion.level === 'soft' ? 160 : 260)}
          exiting={motion.level === 'off' ? undefined : FadeOut.duration(120)}
          style={{ flex: 1, gap: 1, minHeight: 34 }}
        >
          <Text style={[design.type.heading, { color: design.colors.ink, fontSize: 15 }]} numberOfLines={1}>
            {t(slide.title)}
          </Text>
          <Text style={[design.type.caption, { color: design.colors.inkSoft }]} numberOfLines={2}>
            {t(slide.body)}
          </Text>
        </Animated.View>
        <Pressable
          onPress={dismissBanner}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('guest.dismiss')}
        >
          <SketchIcon name="close" size={16} color={design.colors.inkSoft} />
        </Pressable>
      </View>

      <View style={styles.actions}>
        <SketchButton label={t('guest.cta')} size="sm" icon="user" onPress={() => router.push('/(auth)/sign-in')} />
        <SketchBadge label={t('guest.freeBadge')} tone="mint" icon="shield" style={styles.badge} />
      </View>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconWrap: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  badge: { flexShrink: 0, maxWidth: '100%' },
});
