import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { palettes, spacing, radii, stroke, shadow, wobble, durations, seeds, type Palette, type ThemeName } from './tokens';
import { type as typeScale, type TypeScale } from './typography';

export type Design = {
  name: ThemeName;
  colors: Palette;
  spacing: typeof spacing;
  radii: typeof radii;
  stroke: typeof stroke;
  shadow: typeof shadow;
  wobble: typeof wobble;
  durations: typeof durations;
  seeds: typeof seeds;
  type: TypeScale;
  isDark: boolean;
};

const DesignContext = createContext<Design | null>(null);

type Props = {
  children: ReactNode;
  /** Kullanıcının seçimi; 'system' ise cihaz tercihine uyulur. */
  mode?: ThemeName | 'system';
};

export function DesignProvider({ children, mode = 'paper' }: Props) {
  const system = useColorScheme();

  const design = useMemo<Design>(() => {
    const resolved: ThemeName = mode === 'system' ? (system === 'dark' ? 'ink' : 'paper') : mode;
    return {
      name: resolved,
      colors: palettes[resolved],
      spacing,
      radii,
      stroke,
      shadow,
      wobble,
      durations,
      seeds,
      type: typeScale,
      isDark: resolved === 'ink',
    };
  }, [mode, system]);

  return <DesignContext.Provider value={design}>{children}</DesignContext.Provider>;
}

export function useDesign(): Design {
  const ctx = useContext(DesignContext);
  if (!ctx) throw new Error('useDesign, DesignProvider içinde kullanılmalı');
  return ctx;
}

/** Palet yardımcıları: pastel dolgu adları tek yerde. */
export type PastelTone = 'lavender' | 'mint' | 'butter' | 'blush' | 'sky' | 'peach' | 'plain' | 'accent';

export function pastelColor(design: Design, tone: PastelTone): string {
  switch (tone) {
    case 'plain':
      return design.colors.card;
    case 'accent':
      return design.colors.accentSoft;
    default:
      return design.colors[tone];
  }
}
