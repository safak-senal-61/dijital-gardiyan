import React, { memo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { markFor, type AppGlyph } from '@/features/apps/brandIcons';
import { pastelColor, useDesign } from '@/design-system/theme';

/**
 * Uygulama simgesi.
 *
 * - Cihaz gerçek simgeyi verdiyse (`iconUri`) o gösterilir.
 * - Verilmediyse tanınmış uygulamalar için sade marka işareti, tanınmayanlar
 *   için uygulama adının baş harfi çizilir. Renk ada göre deterministiktir,
 *   yani aynı uygulama her açılışta aynı görünür.
 */

type Glyph = { paths: string[]; circles?: { cx: number; cy: number; r: number }[]; fills?: string[] };

const glyphs: Record<AppGlyph, Glyph> = {
  whatsapp: {
    paths: [
      'M4.6 12.1 A7.4 7.4 0 1 1 8.4 18.8 L4.3 19.9 L5.5 16.1 A7.3 7.3 0 0 1 4.6 12.1',
      'M9.2 8.9 Q9.6 13.4 14.8 14.4 L15.9 12.8 L13.8 12.1 L12.8 13.1 Q11.4 12.7 10.8 11.3 L11.9 10.3 L11.2 8.3 Z',
    ],
  },
  youtube: {
    paths: [
      'M3.7 8.5 Q3.9 6.4 6 6.3 L18.1 6.2 Q20.2 6.4 20.3 8.5 L20.3 15.5 Q20.1 17.6 18.1 17.7 L6 17.8 Q3.9 17.6 3.7 15.5 Z',
      'M10.2 9.5 L15.3 12 L10.2 14.5 Z',
    ],
    fills: ['M10.2 9.5 L15.3 12 L10.2 14.5 Z'],
  },
  tiktok: {
    paths: ['M12.6 4.2 L12.6 14.4 A3.3 3.3 0 1 1 9.3 11.1', 'M12.6 6.6 Q14.2 8.8 17 9'],
  },
  instagram: {
    paths: ['M7.5 4 L16.5 3.9 Q20 4.1 20 7.5 L20.1 16.5 Q20 20 16.5 20.1 L7.5 20 Q4 20 3.9 16.5 L3.9 7.5 Q4 4 7.5 4'],
    circles: [
      { cx: 12, cy: 12, r: 4 },
      { cx: 17, cy: 7.1, r: 0.9 },
    ],
  },
  x: { paths: ['M5.3 4.5 L18.7 19.5', 'M18.5 4.5 L5.5 19.5'] },
  spotify: {
    paths: ['M7.3 9.3 Q12 7.9 16.7 9.7', 'M7.9 12.4 Q11.9 11.2 16 12.8', 'M8.4 15.4 Q11.7 14.4 15.2 15.6'],
    circles: [{ cx: 12, cy: 12, r: 8.3 }],
  },
  netflix: { paths: ['M8.1 4.2 L8.1 19.8', 'M15.9 4.2 L15.9 19.8', 'M8.3 4.4 L15.8 19.6'] },
  telegram: {
    paths: ['M20.2 5.2 L3.9 11.7 L9.8 13.7 L11.9 19.3 L14.5 14.3 Z', 'M9.9 13.7 L20.1 5.4'],
    circles: [{ cx: 6.4, cy: 14.6, r: 0.7 }],
  },
  messenger: {
    paths: [
      'M4.7 11.9 A7.4 7.4 0 1 1 12 19.2 Q9.7 19.2 7.7 18 L4.2 19.3 L5.2 16.2 A7.3 7.3 0 0 1 4.7 11.9',
      'M8.6 13.7 L12.4 9.2 L11.6 12.1 L14.8 10.6 L10.9 15.2 L11.7 12.2 Z',
    ],
  },
  chrome: {
    paths: ['M12 3.7 L12 8.4', 'M19.2 16 L14.9 13.6', 'M4.8 16 L9.1 13.6'],
    circles: [
      { cx: 12, cy: 12, r: 8.3 },
      { cx: 12, cy: 12, r: 3.4 },
    ],
  },
  pinterest: {
    paths: ['M9.2 20.3 Q10.3 16.3 10.9 14.1', 'M8.4 12.7 A6.4 6.4 0 1 1 15.4 13.4 Q14.4 16.7 11.6 16.3 Q10.3 16 10.9 14.1'],
  },
  linkedin: {
    paths: [
      'M5.2 5.2 L18.8 5.1 Q19.9 5.1 19.9 6.2 L20 17.8 Q20 18.9 18.9 18.9 L5.1 19 Q4 19 4 17.9 L4 6.2 Q4 5.2 5.2 5.2',
      'M7.9 10.6 L7.9 16.2',
      'M7.9 7.9 L7.9 8',
      'M11.6 16.2 L11.6 10.6',
      'M11.6 12.8 Q13.6 9.8 15.7 12.1 Q16.3 13 16.3 14.5 L16.3 16.2',
    ],
  },
  amazon: {
    paths: [
      'M9.4 9.4 Q11.7 7.7 13.5 9.5 Q14.3 10.5 14.3 12.1 L14.3 14.4',
      'M14.3 12.1 Q11.3 11.9 10.1 13.3 Q9.7 14.7 11.3 15.1',
      'M6.6 17.4 Q12 20.3 17.7 17.2',
      'M15.9 16.2 L17.9 17.2 L17.3 19.1',
    ],
  },
  bag: { paths: ['M6.3 8.7 L17.7 8.7 L16.9 19.9 L7.1 19.9 Z', 'M9.2 8.5 Q9.2 4.4 12 4.4 Q14.8 4.4 14.8 8.5'] },
  cutlery: {
    paths: [
      'M8.4 4.2 L8.4 19.8',
      'M6.2 4.2 L6.2 10 Q6.2 11.7 8.4 11.7 Q10.6 11.7 10.6 10 L10.6 4.2',
      'M16.1 19.8 L16.1 4.6 Q14.4 7.4 14.9 11.4 Q15.2 13 16.1 13',
    ],
  },
  video: {
    paths: [
      'M4.3 8.7 Q4.5 6.7 6.5 6.7 L13.6 6.7 Q15.6 6.7 15.7 8.7 L15.7 15.3 Q15.5 17.3 13.6 17.3 L6.5 17.3 Q4.5 17.3 4.3 15.3 Z',
      'M16.2 11 L19.9 8.7 L19.9 15.3 L16.2 13',
    ],
  },
  drive: {
    paths: [
      'M9.8 4.4 L2.9 15.6 L7.3 15.6 L14.2 4.4 Z',
      'M14.4 4.4 L21 15.6 L16.6 15.6 L10 4.4 Z',
      'M8.4 17 L11 20.2 L15.8 20.2 L13 17 Z',
    ],
  },
  play: { paths: ['M5.1 4.4 L19.1 12 L5.1 19.6 Z'] },
  appstore: { paths: ['M7.6 19.4 L12.1 5 L16.6 19.4', 'M9.1 14.4 L15.1 14.4'], circles: [{ cx: 12, cy: 12, r: 8.4 }] },
  dropbox: { paths: ['M12 4.1 L7.1 7.2 L12 10.3 L16.9 7.2 Z', 'M7.1 16.1 L12 19.2 L16.9 16.1 L12 13 Z', 'M12 11 L7.1 14.1 L12 17.2 L16.9 14.1 Z'] },
  discord: {
    paths: [
      'M7.1 6.5 Q12 5.1 16.9 6.5 Q19 11 18.1 17 Q15.5 18.4 14.2 17.4 L13.6 16.1 Q12 16.5 10.4 16.1 L9.8 17.4 Q8.5 18.4 5.9 17 Q5 11 7.1 6.5',
      'M9.7 11.6 L9.7 12.4',
      'M14.3 11.6 L14.3 12.4',
    ],
    circles: [
      { cx: 9.7, cy: 12, r: 0.9 },
      { cx: 14.3, cy: 12, r: 0.9 },
    ],
  },
  facebook: { paths: ['M13.5 20.1 L13.5 12.4 L16.1 12.4 L16.5 9.4 L13.5 9.4 Q13.5 7.5 15.1 7.5 L16.5 7.5', 'M9.4 12.4 L16.3 12.4'] },
  mail: { paths: ['M4.6 7.4 L19.3 7.4 L19.3 16.6 L4.7 16.6 Z', 'M4.8 7.7 L12 12.9 L19.1 7.7'] },
  pin: {
    paths: ['M12 3.9 Q17.5 3.9 17.5 9.6 Q17.5 14 12 20.2 Q6.5 14 6.5 9.6 Q6.5 3.9 12 3.9'],
    circles: [{ cx: 12, cy: 9.5, r: 2.4 }],
  },
  ghost: {
    paths: [
      'M12 3.7 Q16.6 3.7 16.6 9 Q16.6 11.4 18 12.6 Q19 13.4 17.6 13.9 L15.4 14.3 Q15 16 13.8 16.6 L12 20.2 L10.2 16.6 Q9 16 8.6 14.3 L6.4 13.9 Q5 13.4 6 12.6 Q7.4 11.4 7.4 9 Q7.4 3.7 12 3.7',
    ],
    circles: [
      { cx: 9.9, cy: 9.4, r: 0.8 },
      { cx: 14.1, cy: 9.4, r: 0.8 },
    ],
  },
  game: {
    paths: [
      'M7.4 8.7 L16.6 8.7 Q20 8.9 20.4 13 Q20.6 17.4 17.6 17.6 Q15.6 17.6 14.4 15.4 L9.6 15.4 Q8.4 17.6 6.4 17.6 Q3.4 17.4 3.6 13 Q4 8.9 7.4 8.7',
      'M7.6 11 L7.6 13.6',
      'M6.3 12.3 L8.9 12.3',
    ],
    circles: [
      { cx: 16.1, cy: 11.6, r: 0.9 },
      { cx: 17.8, cy: 13.2, r: 0.9 },
    ],
  },
  reddit: {
    paths: ['M12 6.6 L12 3.9', 'M12 3.9 L14.4 4.6'],
    circles: [
      { cx: 12, cy: 13.4, r: 6.4 },
      { cx: 9.7, cy: 12.8, r: 0.9 },
      { cx: 14.3, cy: 12.8, r: 0.9 },
      { cx: 15.6, cy: 4.6, r: 1.1 },
    ],
  },
  twitch: {
    paths: ['M5.1 4.4 L19.1 4.4 L19.1 13 L15.9 16.2 L12.9 16.2 L10.5 18.6 L10.5 16.2 L5.1 16.2 Z', 'M9.6 8 L9.6 12.4', 'M14.6 8 L14.6 12.4'],
  },
  chat: { paths: ['M4.7 11.9 A7.4 7.4 0 1 1 12 19.2 Q9.7 19.2 7.7 18 L4.2 19.3 L5.2 16.2 A7.3 7.3 0 0 1 4.7 11.9'] },
};

export type AppIconProps = {
  appIdentifier: string;
  displayName: string;
  /** Cihazın verdiği gerçek simge (data URI). */
  iconUri?: string;
  size?: number;
  /** Simgenin altında adı gösterilsin mi (ızgara kartlarında). */
  label?: string;
};

export const AppIcon = memo(function AppIcon({ appIdentifier, displayName, iconUri, size = 56 }: AppIconProps) {
  const design = useDesign();
  const mark = markFor({ appIdentifier, displayName });
  const radius = Math.round(size * 0.28);

  if (iconUri) {
    return (
      <Image
        source={{ uri: iconUri }}
        style={{ width: size, height: size, borderRadius: radius }}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }

  const glyph = mark.glyph ? glyphs[mark.glyph] : null;

  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: pastelColor(design, mark.tone),
          borderColor: design.colors.inkFaint,
        },
      ]}
      accessible={false}
    >
      {glyph ? (
        <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24">
          {glyph.circles?.map((circle) => (
            <Circle
              key={`${circle.cx}-${circle.cy}-${circle.r}`}
              cx={circle.cx}
              cy={circle.cy}
              r={circle.r}
              stroke={design.colors.ink}
              strokeWidth={1.6}
              fill="none"
            />
          ))}
          {glyph.paths.map((path) => (
            <Path key={path} d={path} stroke={design.colors.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
          {glyph.fills?.map((path) => (
            <Path key={`fill-${path}`} d={path} fill={design.colors.ink} stroke="none" />
          ))}
        </Svg>
      ) : (
        <Text
          style={{
            color: design.colors.ink,
            fontFamily: design.type.heading.fontFamily,
            fontSize: size * 0.38,
            lineHeight: size * 0.46,
          }}
        >
          {mark.initials}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.4, overflow: 'hidden' },
});
