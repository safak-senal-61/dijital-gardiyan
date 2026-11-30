import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Illustration, SketchBadge, SketchButton, SketchCard, SketchIcon } from '@/components/hand-drawn';
import { Screen } from '@/components/layout/Screen';
import { formatDuration } from '@/lib/format';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDesign } from '@/design-system/theme';

const options = [60, 90, 120, 180, 240, 300, 360, 420] as const;

export default function GoalEditorScreen() {
  const design = useDesign();
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'tr' ? 'tr' : 'en';
  const saved = useSettingsStore((s) => s.dailyGoalSeconds);
  const setDailyGoal = useSettingsStore((s) => s.setDailyGoal);
  const [minutes, setMinutes] = useState(Math.round(saved / 60));

  return (
    <Screen contentStyle={{ paddingHorizontal: 18 }}>
      <View style={styles.header}>
        <Text style={[design.type.display, { color: design.colors.ink, fontSize: 34 }]}>{t('home.editGoal')}</Text>
        <SketchButton label={t('common.close')} variant="ghost" size="sm" onPress={() => router.back()} />
      </View>

      <SketchCard tone="butter" padding={18} seed={221} rotate={-0.6} style={{ marginTop: 12, alignItems: 'center' }} hatch>
        <Illustration name="onboarding-goal" size={124} style={{ marginBottom: -10 }} />
        <Text style={[design.type.numberHero, { color: design.colors.ink, fontSize: 58, lineHeight: 76 }]}>
          {formatDuration(minutes * 60, locale)}
        </Text>
        <SketchBadge label={t('profile.goal')} tone="lavender" icon="target" />
      </SketchCard>

      <View style={styles.grid}>
        {options.map((value, index) => {
          const active = value === minutes;
          return (
            <SketchCard
              key={value}
              onPress={() => setMinutes(value)}
              tone={active ? 'lavender' : 'plain'}
              padding={0}
              radius={14}
              seed={30 + index * 3}
              rotate={index % 2 ? 0.4 : -0.5}
              style={styles.option}
            >
              <View style={styles.optionInner}>
                <Text style={[design.type.body, { color: design.colors.ink, fontSize: 18 }]}>
                  {formatDuration(value * 60, locale)}
                </Text>
                {active ? <SketchIcon name="check" size={15} color={design.colors.success} strokeWidth={2.4} /> : null}
              </View>
            </SketchCard>
          );
        })}
      </View>

      <Text style={[design.type.captionItalic, { color: design.colors.inkSoft, marginTop: 12 }]}>
        {t('onboarding.goalSubtitle')}
      </Text>

      <View style={styles.actions}>
        <SketchButton
          label={t('common.save')}
          icon="check"
          size="lg"
          fullWidth
          onPress={() => {
            setDailyGoal(minutes * 60);
            router.back();
          }}
        />
        <SketchButton label={t('common.cancel')} variant="ghost" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 16 },
  option: { width: '48%' },
  optionInner: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actions: { marginTop: 20, gap: 8 },
});
