import React, { memo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { useDesign } from '@/design-system/theme';

/**
 * Karalama tarzı ikon seti — 24×24 ızgara, yuvarlak uçlu tek kalem.
 * Koordinatlar bilinçli olarak birkaç ondalık sapmalı: düzgün geometri
 * "vektör ikon" gibi duruyor, sapma ise elle çizilmiş hissi veriyor.
 */

export type SketchIconName =
  | 'home'
  | 'chart'
  | 'target'
  | 'trophy'
  | 'user'
  | 'bell'
  | 'lock'
  | 'unlock'
  | 'flame'
  | 'plus'
  | 'arrowRight'
  | 'arrowLeft'
  | 'chevronRight'
  | 'check'
  | 'clock'
  | 'sparkle'
  | 'gear'
  | 'play'
  | 'pause'
  | 'moon'
  | 'shield'
  | 'close'
  | 'users'
  | 'pencil'
  | 'book'
  | 'coffee'
  | 'music'
  | 'heart'
  | 'star'
  | 'sun'
  | 'calendar'
  | 'search'
  | 'share'
  | 'trash'
  | 'apps'
  | 'hourglass'
  | 'refresh'
  | 'coffee-cup'
  | 'document';

type Glyph = { paths: string[]; circles?: { cx: number; cy: number; r: number }[]; fills?: string[] };

const glyphs: Record<SketchIconName, Glyph> = {
  document: {
    paths: [
      'M7.2 3.6 Q7 3.2 7.6 3.2 L14.2 3.3 L18 7.2 L17.9 20.3 Q17.9 20.8 17.3 20.8 L7.4 20.7 Q6.9 20.7 6.9 20.1 L7 3.9',
      'M14.1 3.4 L14 7.4 L17.8 7.3',
      'M9.2 11.2 L15.4 11.3',
      'M9.2 14.4 L15.4 14.5',
    ],
  },
  home: {
    paths: [
      'M4.2 11.4 L11.6 4.4 Q12 4 12.5 4.5 L19.9 11.6',
      'M6.1 10.2 L6 19.4 Q6 20.4 7 20.3 L17.1 20.4 Q18 20.4 18 19.4 L17.9 10.3',
      'M10.3 20.2 L10.3 15.2 Q10.4 14.2 11.4 14.2 L12.9 14.2 Q13.9 14.2 13.9 15.2 L13.9 20.1',
    ],
  },
  chart: {
    paths: [
      'M4 20.2 L4.1 4.2',
      'M3.8 20.3 L20.4 20.2',
      'M7.4 16.6 L7.5 12.1',
      'M11.6 16.5 L11.7 8.3',
      'M15.7 16.6 L15.8 10.4',
      'M19.6 16.5 L19.7 6.2',
    ],
  },
  target: {
    paths: ['M3.9 12.1 A8.1 8.1 0 1 1 12.2 20.2 A7.9 7.9 0 1 1 3.9 12.1'],
    circles: [
      { cx: 12, cy: 12, r: 5.2 },
      { cx: 12.1, cy: 12.1, r: 1.8 },
    ],
  },
  trophy: {
    paths: [
      'M7.4 4.3 L16.6 4.2 L16.2 10.2 Q15.6 14.4 12 14.5 Q8.4 14.4 7.8 10.1 Z',
      'M7.5 5.6 L4.6 5.9 Q4.3 8.6 6.3 9.6 L7.9 10',
      'M16.4 5.5 L19.3 5.8 Q19.6 8.5 17.7 9.5 L16.2 9.9',
      'M11.8 14.6 L11.9 18',
      'M8.4 20.3 L15.6 20.2',
      'M9.6 18.1 L14.4 18.1',
    ],
  },
  user: {
    paths: [
      'M4.6 20.4 Q5.1 14.6 11.9 14.5 Q18.7 14.6 19.3 20.3',
      'M7.9 8.1 A4.2 4.2 0 1 1 16 7.9 A4.2 4.2 0 1 1 7.9 8.1',
    ],
  },
  bell: {
    paths: [
      'M6.2 17.1 Q7.1 15.7 7.1 12.4 Q7.2 5.9 12 5.8 Q16.9 5.9 16.9 12.4 Q16.9 15.8 17.9 17.1 Z',
      'M10 19.2 Q10.6 20.8 12 20.8 Q13.4 20.7 14 19.1',
      'M12 5.7 L12 3.6',
    ],
  },
  lock: {
    paths: [
      'M6.4 11.1 L17.6 11 Q18.4 11 18.4 12 L18.3 19.2 Q18.2 20.1 17.4 20.1 L6.6 20.2 Q5.7 20.2 5.7 19.2 L5.8 11.9 Q5.8 11.1 6.4 11.1',
      'M8.6 10.9 L8.5 7.8 Q8.4 4.2 12 4.1 Q15.6 4.2 15.5 7.9 L15.4 10.8',
      'M11.9 14.2 L12 16.9',
    ],
  },
  unlock: {
    paths: [
      'M6.4 11.1 L17.6 11 Q18.4 11 18.4 12 L18.3 19.2 Q18.2 20.1 17.4 20.1 L6.6 20.2 Q5.7 20.2 5.7 19.2 L5.8 11.9 Q5.8 11.1 6.4 11.1',
      'M8.6 10.9 L8.6 7.2 Q8.8 4.1 11.6 4.1',
      'M11.9 14.2 L12 16.9',
    ],
  },
  flame: {
    paths: [
      'M12.1 3.4 Q14.9 7.4 14.4 10.1 Q16.4 9.1 16.7 7.9 Q18.9 12.7 16.9 16.6 Q15.1 20.3 11.9 20.4 Q8.6 20.3 6.9 16.9 Q5 13 8.2 8.4 Q8.6 11 9.9 11.6 Q9.4 7.4 12.1 3.4',
    ],
  },
  plus: { paths: ['M12 5.2 L12 18.9', 'M5.2 12.1 L18.8 12'] },
  arrowRight: { paths: ['M4.2 12.1 L19.2 12', 'M14.4 6.8 L19.6 12 L14.3 17.4'] },
  arrowLeft: { paths: ['M19.8 12 L4.8 12.1', 'M9.6 6.8 L4.4 12 L9.7 17.4'] },
  chevronRight: { paths: ['M9.2 5.4 L16.4 12.1 L9.1 18.7'] },
  check: { paths: ['M4.8 12.9 L9.7 18.1 L19.4 5.9'] },
  clock: {
    paths: ['M3.9 12.1 A8.2 8.2 0 1 1 12.1 20.3 A8.1 8.1 0 1 1 3.9 12.1', 'M11.9 6.8 L12 12.4 L16.2 14.6'],
  },
  sparkle: {
    paths: [
      'M12.1 3.6 Q13.4 9.7 18.9 11.9 Q13.4 14.2 12 20.2 Q10.6 14.2 5.1 11.9 Q10.7 9.6 12.1 3.6',
      'M18.6 3.6 L18.7 6.4',
      'M4.4 17.9 L4.5 20.3',
    ],
  },
  gear: {
    paths: [
      'M12 8.6 A3.5 3.5 0 1 1 11.9 15.6 A3.5 3.5 0 1 1 12 8.6',
      'M12 3.6 L12.5 5.9 M12.1 18.2 L12.6 20.5 M4.2 12.2 L6.6 12.5 M17.5 12 L19.9 12.2 M6.6 6.7 L8.3 8.4 M15.6 15.5 L17.4 17.3 M6.7 17.4 L8.5 15.6 M15.5 8.5 L17.3 6.8',
    ],
  },
  play: { paths: ['M8.2 5.2 Q8.1 4.4 8.9 4.9 L19 11.7 Q19.7 12.1 19 12.6 L8.9 19.4 Q8.1 19.9 8.2 19 L8.2 5.2'] },
  pause: { paths: ['M8.6 4.8 L8.5 19.2', 'M15.4 4.9 L15.5 19.1'] },
  moon: { paths: ['M16.6 3.9 Q9.6 4.5 8 11.3 Q6.7 18 13.6 19.9 Q9.1 21.4 6.4 17.2 Q3 11.3 8 6.4 Q11.6 3.1 16.6 3.9'] },
  shield: {
    paths: ['M12.1 3.2 Q16.5 5.6 19.4 6.1 Q19.1 15.4 12.2 20.6 Q5.3 15.3 4.9 6.1 Q8.1 5.4 12.1 3.2', 'M8.9 11.8 L11.6 14.9 L15.5 8.8'],
  },
  close: { paths: ['M6 6.2 L18.1 18.2', 'M18.2 6.1 L5.9 18.3'] },
  users: {
    paths: [
      'M2.9 19.6 Q3.3 14.4 7.6 14.3 Q11.9 14.4 12.3 19.5',
      'M5.1 8.9 A2.9 2.9 0 1 1 10.9 8.7 A2.9 2.9 0 1 1 5.1 8.9',
      'M13.6 19.4 Q13.9 15.9 16.9 15.4 Q20.4 15.6 20.7 19.3',
      'M15.2 10.4 A2.4 2.4 0 1 1 19.9 10.2 A2.4 2.4 0 1 1 15.2 10.4',
    ],
  },
  pencil: {
    paths: ['M4.4 19.7 L8.1 18.8 L19.2 7.4 Q20.1 6.4 19.1 5.4 Q18.1 4.5 17.2 5.4 L6 16.7 Z', 'M15.7 6.9 L18.4 9.6', 'M4.4 19.7 L6 16.7'],
  },
  book: {
    paths: [
      'M4.4 4.9 Q9.2 3.8 11.9 5.9 L12 20.1 Q9.3 18 4.5 19 Z',
      'M19.6 4.8 Q14.8 3.7 12.1 5.9 L12 20.1 Q14.7 18 19.5 19 Z',
    ],
  },
  coffee: {
    paths: [
      'M4.6 8.4 L16.2 8.3 L15.6 16.4 Q15.3 19 12.6 19.1 L8.3 19.2 Q5.6 19 5.3 16.3 Z',
      'M16.3 10.2 Q19.6 10.1 19.5 12.7 Q19.4 15.3 16.1 15.2',
      'M8.2 5.2 Q9.1 3.9 8.3 2.9',
      'M12 5.3 Q12.9 4 12.1 3',
    ],
  },
  'coffee-cup': {
    paths: ['M5 8.6 L15.9 8.5 L15.3 16.6 Q15 18.8 12.6 18.8 L8.4 18.9 Q6 18.7 5.7 16.5 Z', 'M16 10.4 Q19 10.3 18.9 12.6 Q18.8 14.9 15.8 14.8'],
  },
  music: {
    paths: ['M9.4 17.8 L9.5 5.6 L19 4.1 L19.1 15.6', 'M9.4 8.4 L19 6.9'],
    circles: [
      { cx: 6.9, cy: 18.4, r: 2.5 },
      { cx: 16.6, cy: 16.2, r: 2.5 },
    ],
  },
  heart: {
    paths: ['M12 20.2 Q3.8 14.7 4.1 9.2 Q4.4 5 8 4.9 Q10.8 5 12 7.9 Q13.3 4.9 16.1 4.9 Q19.7 5.1 19.9 9.3 Q20.1 14.8 12 20.2'],
    fills: [],
  },
  star: {
    paths: ['M12 3.6 L14.5 9.4 L20.4 9.8 L15.8 13.9 L17.4 20 L12 16.4 L6.5 19.9 L8.2 13.8 L3.6 9.7 L9.5 9.3 Z'],
  },
  sun: {
    paths: [
      'M6.6 6.8 A7.4 7.4 0 1 1 17.5 17.4 A7.3 7.3 0 1 1 6.6 6.8',
      'M12 1.8 L12 3.6 M12 20.3 L12 22.2 M1.9 12 L3.8 12 M20.2 12 L22.1 12',
      'M4.9 4.9 L6.2 6.2 M17.8 17.9 L19.1 19.2 M19.2 4.8 L17.9 6.1 M6.1 17.8 L4.8 19.1',
    ],
  },
  calendar: {
    paths: [
      'M4.4 6.9 L19.6 6.8 Q20.2 6.8 20.2 7.6 L20.1 19.4 Q20 20.2 19.2 20.2 L4.7 20.3 Q3.9 20.3 3.9 19.4 L4 7.6 Q4 6.9 4.4 6.9',
      'M3.9 10.9 L20.1 10.8',
      'M8.2 4.1 L8.1 8.4',
      'M15.7 4.2 L15.8 8.3',
    ],
  },
  search: {
    paths: ['M5 11.1 A6.2 6.2 0 1 1 17.2 11.2 A6.1 6.1 0 1 1 5 11.1', 'M15.7 15.9 L20.4 20.6'],
  },
  share: {
    paths: ['M12 3.4 L12 15.1', 'M7.7 7.5 L12 3.2 L16.4 7.4', 'M5.4 12.9 L5.3 19.7 Q5.3 20.5 6.1 20.5 L17.9 20.4 Q18.7 20.4 18.7 19.6 L18.6 12.8'],
  },
  trash: {
    paths: ['M5.1 7.1 L18.9 7', 'M9.1 7 L9.6 4.5 Q9.7 3.9 10.4 3.9 L13.6 3.8 Q14.3 3.8 14.4 4.4 L14.9 6.9', 'M6.7 7.4 L7.7 19.7 Q7.8 20.4 8.6 20.4 L15.5 20.3 Q16.3 20.3 16.4 19.5 L17.2 7.3'],
  },
  apps: {
    paths: [
      'M4.6 5.1 L10 5 Q10.5 5 10.5 5.6 L10.4 10.4 Q10.4 11 9.8 11 L4.8 11.1 Q4.2 11.1 4.2 10.4 L4.3 5.7 Q4.3 5.1 4.6 5.1',
      'M13.6 5.2 L19 5.1 Q19.5 5.1 19.5 5.7 L19.4 10.5 Q19.4 11.1 18.8 11.1 L13.8 11.2 Q13.2 11.2 13.2 10.5 L13.3 5.8 Q13.3 5.2 13.6 5.2',
      'M4.7 13.5 L10.1 13.4 Q10.6 13.4 10.6 14 L10.5 18.8 Q10.5 19.4 9.9 19.4 L4.9 19.5 Q4.3 19.5 4.3 18.8 L4.4 14.1 Q4.4 13.5 4.7 13.5',
      'M13.7 13.6 L19.1 13.5 Q19.6 13.5 19.6 14.1 L19.5 18.9 Q19.5 19.5 18.9 19.5 L13.9 19.6 Q13.3 19.6 13.3 18.9 L13.4 14.2 Q13.4 13.6 13.7 13.6',
    ],
  },
  hourglass: {
    paths: ['M6.6 3.9 L17.4 3.8 L17.3 6.4 Q17.2 9.6 12.1 11.9 Q7 9.7 6.9 6.4 Z', 'M6.8 20.3 L17.6 20.2 L17.5 17.6 Q17.3 14.4 12.2 12.1 Q7.1 14.3 7 17.5 Z', 'M7.6 3.9 L16.4 3.9', 'M7.7 20.3 L16.5 20.2'],
  },
  refresh: {
    paths: ['M19.4 12.1 Q19.1 18.9 12.2 19.6 Q5.6 20 4.7 13.9', 'M4.6 11.9 Q4.9 5.1 11.8 4.4 Q18.4 4 19.3 10.1', 'M16.6 10.6 L19.5 10.2 L19.1 7.4', 'M7.4 13.4 L4.5 13.8 L4.9 16.6'],
  },
};

export type SketchIconProps = {
  name: SketchIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** İçi taranmış (dolgulu) ikon */
  filled?: boolean;
  fillColor?: string;
};

function SketchIconImpl({ name, size = 24, color, strokeWidth = 1.7, filled = false, fillColor }: SketchIconProps) {
  const design = useDesign();
  const stroke = color ?? design.colors.ink;
  const glyph = glyphs[name];
  const scale = size / 24;

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {glyph.paths.map((d, index) => (
        <Path
          key={`${name}-p-${index}`}
          d={d}
          stroke={stroke}
          strokeWidth={strokeWidth / scale}
          fill={filled ? fillColor ?? stroke : 'none'}
          fillOpacity={filled ? 0.18 : 0}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {glyph.circles?.map((c, index) => (
        <Circle
          key={`${name}-c-${index}`}
          cx={c.cx}
          cy={c.cy}
          r={c.r}
          stroke={stroke}
          strokeWidth={strokeWidth / scale}
          fill="none"
        />
      ))}
    </Svg>
  );
}

export const SketchIcon = memo(SketchIconImpl);
export const iconNames = Object.keys(glyphs) as SketchIconName[];
