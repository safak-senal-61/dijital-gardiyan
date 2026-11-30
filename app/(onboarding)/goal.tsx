import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SketchBadge, SketchButton, SketchCard, SketchIcon } from '@/components/hand-drawn';
import { Screen } from '@/components/layout/Screen';
import { formatDuration } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

const options = [90, 120, 180, 240, 300, 360] as const;

export default function GoalScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const saved = useSettingsStore((s) => s.dailyGoalSeconds);
  const setDailyGoal = useSettingsStore((s) => s.setDailyGoal);
  const setOnboarded = useSettingsStore((s) => s.setOnboarded);
  const [minutes, setMinutes] = useState(Math.round(saved / 60));

  return (
    <Screen contentStyle={{ paddingHorizontal: 20 }}>
      <Text style={[design.type.display, { color: design.colors.ink, fontSize: 40, marginTop: 18 }]}>
        {t('onboarding.goalTitle')}
      </Text>
      <Text style={[design.type.body, { color: design.colors.inkSoft, marginTop: 2, fontSize: 16.5 }]}>
        {t('onboarding.goalSubtitle')}
      </Text>

      <SketchCard tone="lavender" seed={31} padding={24} rotate={-0.6} tape style={{ marginTop: 20, alignItems: 'center' }} hatch>
        <Text style={[design.type.numberHero, { color: design.colors.ink, fontSize: 62 }]}>
          {formatDuration(minutes * 60, locale)}
        </Text>
        <SketchBadge label={t('profile.goal')} tone="mint" icon="target" />
      </SketchCard>

      <View style={styles.grid}>
        {options.map((value, index) => {
          const active = value === minutes;
          return (
            <SketchCard
              key={value}
              onPress={() => setMinutes(value)}
              tone={active ? 'butter' : 'plain'}
              padding={0}
              radius={16}
              seed={40 + index * 4}
              rotate={index % 2 === 0 ? -0.6 : 0.5}
              style={styles.option}
            >
              <View style={styles.optionInner}>
                <Text style={[design.type.body, { color: design.colors.ink, fontSize: 19 }]}>
                  {formatDuration(value * 60, locale)}
                </Text>
                {active ? <SketchIcon name="check" size={17} color={design.colors.success} strokeWidth={2.4} /> : null}
              </View>
            </SketchCard>
          );
        })}
      </View>

      <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 12 }]}>
        {t('onboarding.privacyNote')}
      </Text>

      <View style={{ marginTop: 22 }}>
        <SketchButton
          label={t('onboarding.start')}
          iconRight="arrowRight"
          size="lg"
          fullWidth
          onPress={() => {
            setDailyGoal(minutes * 60);
            setOnboarded(true);
            router.push('/permissions');
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 16 },
  option: { width: '48%' },
  optionInner: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
