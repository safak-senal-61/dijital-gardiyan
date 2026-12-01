import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import type { AiArtName } from '@/assets/illustrations/ai';

import {
  AiArt,
  Illustration,
  SketchBackground,
  SketchButton,
  SketchCard,
  SketchIcon,
  type IllustrationName,
  type SketchIconName,
} from '@/components/hand-drawn';
import { breakpointFor } from '@/design-system/breakpoints';
import { useDesign } from '@/design-system/theme';
import { formatDurationShort, type Locale } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';

import { AppUsageGrid } from '@/features/apps/AppUsageGrid';
import { getDemoToday } from '@/features/usage/demo';
import { useUsage } from '@/features/usage/useUsage';
import { DemoTag } from '@/components/layout/Bits';

type Slide = {
  key: string;
  title: string;
  body: string;
  icon: SketchIconName;
  accent: SketchIconName;
  art?: IllustrationName;
  /** Yapay zekâ ile üretilmiş büyük sahne görseli (varsa `art` yerine kullanılır). */
  aiArt?: AiArtName;
  tone: 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'plain';
  rotate: number;
  /** 'apps' ise slayt illüstrasyon yerine canlı uygulama ızgarasını gösterir. */
  variant?: 'apps';
};

export default function WelcomeScreen() {
  const design = useDesign();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  // Geniş ekranda slaytlar ortalanır; kaydırma adımı gerçek slayt genişliğidir.
  const { contentMaxWidth } = breakpointFor(windowWidth);
  const slideWidth = Math.min(windowWidth, contentMaxWidth);
  const setOnboarded = useSettingsStore((s) => s.setOnboarded);
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Slide>>(null);

  const slides: Slide[] = [
    { key: 'apps', title: t('onboarding.appsTitle'), body: t('onboarding.appsBody'), icon: 'apps', accent: 'chart', tone: 'plain', rotate: -0.4, variant: 'apps' },
    { key: 's1', title: t('onboarding.s1Title'), body: t('onboarding.s1Body'), icon: 'shield', accent: 'lock', aiArt: 'ai-guardian', tone: 'lavender', rotate: -1 },
    { key: 's2', title: t('onboarding.s2Title'), body: t('onboarding.s2Body'), icon: 'chart', accent: 'clock', art: 'onboarding-time', tone: 'mint', rotate: 0.8 },
    { key: 's3', title: t('onboarding.s3Title'), body: t('onboarding.s3Body'), icon: 'target', accent: 'check', art: 'onboarding-goal', tone: 'butter', rotate: -0.7 },
    { key: 's4', title: t('onboarding.s4Title'), body: t('onboarding.s4Body'), icon: 'trophy', accent: 'users', aiArt: 'ai-challenge', tone: 'blush', rotate: 0.9 },
    { key: 's5', title: t('onboarding.s5Title'), body: t('onboarding.s5Body'), icon: 'sparkle', accent: 'sun', art: 'mascot-guardian', tone: 'sky', rotate: -0.6 },
  ];

  const goNext = () => {
    if (index >= slides.length - 1) {
      setOnboarded(true);
      router.push('/goal');
      return;
    }
    listRef.current?.scrollToOffset({ offset: (index + 1) * slideWidth, animated: true });
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
    if (next !== index) setIndex(next);
  };

  return (
    <SketchBackground>
      <View style={[styles.root, { paddingTop: 18, maxWidth: contentMaxWidth, alignSelf: 'center', width: '100%' }]}>
        <View style={styles.topBar}>
          <View>
            <Text style={[design.type.display, { color: design.colors.ink, fontSize: 34, lineHeight: 36 }]}>
              {t('common.appName')}
            </Text>
            <Text style={[design.type.note, { color: design.colors.inkSoft, marginTop: -4 }]}>
              {t('common.slogan')}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setOnboarded(true);
              router.push('/goal');
            }}
            hitSlop={12}
            accessibilityRole="button"
            style={styles.skip}
          >
            <Text style={[design.type.body, { color: design.colors.inkSoft }]}>{t('common.skip')}</Text>
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={slides}
          keyExtractor={(item) => item.key}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          renderItem={({ item, index: slideIndex }) => (
            <View style={[styles.slide, { width: slideWidth }]}>
              {item.variant === 'apps' ? (
                <Animated.View entering={FadeInDown.duration(320)}>
                  <AppsSlide item={item} />
                </Animated.View>
              ) : (
              <Animated.View entering={FadeInDown.duration(320)}>
                <SketchCard tone={item.tone} padding={22} radius={24} seed={12 + slideIndex * 5} rotate={item.rotate} hatch>
                  <View style={styles.art}>
                    {item.aiArt ? (
                      <AiArt name={item.aiArt} size={196} />
                    ) : item.art ? (
                      <Illustration name={item.art} size={172} />
                    ) : null}
                    <View style={[styles.accentBubble, { backgroundColor: design.colors.card }]}>
                      <SketchIcon name={item.accent} size={24} color={design.colors.ink} strokeWidth={1.8} />
                    </View>
                    <View style={[styles.smallBubble, { backgroundColor: design.colors.card }]}>
                      <SketchIcon name="pencil" size={16} color={design.colors.inkSoft} strokeWidth={1.8} />
                    </View>
                  </View>
                  <Text style={[design.type.title, styles.title, { color: design.colors.ink }]}>{item.title}</Text>
                  <Text style={[design.type.body, styles.body, { color: design.colors.inkSoft }]}>{item.body}</Text>
                </SketchCard>
              </Animated.View>
              )}
            </View>
          )}
        />

        <View style={styles.footer}>
          <Text style={[design.type.captionItalic, styles.step, { color: design.colors.inkSoft }]}>
            {t('onboarding.step', { current: index + 1, total: slides.length })}
          </Text>
          <View style={styles.dots}>
            {slides.map((slide, dotIndex) => (
              <View
                key={slide.key}
                style={[
                  styles.dot,
                  {
                    backgroundColor: dotIndex === index ? design.colors.accent : 'transparent',
                    borderColor: dotIndex === index ? design.colors.accent : design.colors.inkSoft,
                    width: dotIndex === index ? 22 : 9,
                  },
                ]}
              />
            ))}
          </View>

          <Animated.View key={index} entering={FadeIn.duration(180)} style={styles.cta}>
            <SketchButton
              label={index >= slides.length - 1 ? t('onboarding.start') : t('common.continue')}
              iconRight="arrowRight"
              size="lg"
              fullWidth
              onPress={goNext}
            />
          </Animated.View>
        </View>
      </View>
    </SketchBackground>
  );
}

function AppsSlide({ item }: { item: Slide }) {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const usage = useUsage();
  const logoLookup = useSettingsStore((state) => state.logoLookup);
  const locale: Locale = i18n.language.startsWith('en') ? 'en' : 'tr';

  // Gerçek ölçüm varsa o kullanılır; yoksa örnek liste açıkça "demo" etiketlenir.
  const measured = usage.isDemo ? [] : (usage.today?.apps ?? []);
  const apps = measured.length > 0 ? measured : getDemoToday().apps;
  const isPreview = usage.isDemo || measured.length === 0;
  const total = apps.reduce((sum, app) => sum + app.durationSeconds, 0);

  return (
    <SketchCard tone="plain" padding={18} radius={24} seed={9} rotate={item.rotate} hatch>
      <View>
        <Text style={[design.type.title, styles.appsTitle, { color: design.colors.ink }]}>{item.title}</Text>
        <Text style={[design.type.body, styles.appsBody, { color: design.colors.inkSoft }]}>{item.body}</Text>
      </View>

      <SketchCard tone="plain" seed={31} padding={12} radius={18} style={{ marginTop: 14 }}>
        <View style={styles.appsMeta}>
          <View style={styles.appsMetaLeft}>
            <Text style={[design.type.label, { color: design.colors.inkSoft, letterSpacing: 1 }]}>
              {t('onboarding.appsToday')}
            </Text>
            {isPreview ? <DemoTag label={t('common.demo')} /> : null}
          </View>
          <Text style={[design.type.label, { color: design.colors.inkSoft }]}>
            {t('onboarding.appsTotal', { time: formatDurationShort(total, locale) })}
          </Text>
        </View>
        <AppUsageGrid apps={apps} limit={8} locale={locale} iconSize={52} allowLookup={logoLookup && !usage.isDemo} />
      </SketchCard>

      <Text style={[design.type.captionItalic, styles.appsNote, { color: design.colors.inkSoft }]}>
        {isPreview ? t('onboarding.appsPreviewNote') : t('onboarding.appsDeviceNote')}
      </Text>
    </SketchCard>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  appsHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  appsMetaLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  appsTitle: { fontSize: 28, lineHeight: 32 },
  appsBody: { marginTop: 6, fontSize: 15.5, lineHeight: 22 },
  appsMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  appsNote: { marginTop: 10, fontSize: 12.5, lineHeight: 17 },
  step: { textAlign: 'center', fontSize: 12 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  skip: { minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 6 },
  slide: { paddingHorizontal: 20, paddingTop: 22, justifyContent: 'flex-start' },
  art: { height: 200, alignItems: 'center', justifyContent: 'center' },
  accentBubble: {
    position: 'absolute',
    right: '18%',
    top: 18,
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '7deg' }],
  },
  smallBubble: {
    position: 'absolute',
    left: '16%',
    bottom: 24,
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-9deg' }],
  },
  title: { fontSize: 32, lineHeight: 35, marginTop: 4 },
  body: { marginTop: 8, fontSize: 16.5 },
  footer: { paddingHorizontal: 20, paddingBottom: 26, gap: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { height: 9, borderRadius: 5, borderWidth: 1.3 },
  cta: { marginTop: 2 },
});
