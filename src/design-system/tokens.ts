/**
 * Hand-Drawn Design System — tokens
 *
 * Tek doğruluk kaynağı. Bileşenler renk/ölçü değerlerini buradan okur;
 * hiçbir bileşen kendi ham rengini tanımlamaz.
 */

export type ThemeName = 'paper' | 'ink';

export type Palette = {
  /** Sayfa zemini (kâğıt) */
  paper: string;
  /** Kart zemini, kâğıttan bir ton açık */
  card: string;
  /** İkincil zemin (çizgili bölge) */
  cardAlt: string;
  /** Kurşun kalem mürekkebi */
  ink: string;
  /** Soluk mürekkep: ikincil metin, yardımcı çizgiler */
  inkSoft: string;
  /** Çok soluk: ızgara, ayraç */
  inkFaint: string;
  /** Pastel dolgular */
  lavender: string;
  mint: string;
  butter: string;
  blush: string;
  sky: string;
  peach: string;
  /** Vurgu (marka) */
  accent: string;
  accentSoft: string;
  /** Durum */
  success: string;
  warning: string;
  danger: string;
  /** Kâğıt üzerine bant/etiket */
  tape: string;
};

export const palettes: Record<ThemeName, Palette> = {
  paper: {
    paper: '#FAF4E9',
    card: '#FFFCF5',
    cardAlt: '#F4ECDD',
    ink: '#2A2622',
    inkSoft: '#6D6459',
    inkFaint: '#D9CFC0',
    lavender: '#E6DBFA',
    mint: '#D6EFDC',
    butter: '#FBEFB6',
    blush: '#F9D8D2',
    sky: '#D7E8FB',
    peach: '#FAE0C8',
    accent: '#4F46C8',
    accentSoft: '#DCD7F7',
    success: '#3E9A6B',
    warning: '#C9861F',
    danger: '#C65252',
    tape: '#F3E7C9',
  },
  ink: {
    paper: '#0B1020',
    card: '#151C2E',
    cardAlt: '#1D263B',
    ink: '#F1EDE4',
    inkSoft: '#A7AEA6',
    inkFaint: '#2C3550',
    lavender: '#2B2657',
    mint: '#16382E',
    butter: '#3A3320',
    blush: '#3B2328',
    sky: '#152B44',
    peach: '#3A2A1E',
    accent: '#8C86FF',
    accentSoft: '#26234A',
    success: '#5FCB9B',
    warning: '#E5B25C',
    danger: '#F07C7C',
    tape: '#2E2A22',
  },
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

/** El çizimi kenarların düzensizlik ölçüsü (piksel) */
export const wobble = {
  card: 2.4,
  button: 2,
  input: 1.6,
  subtle: 1.2,
} as const;

/** Kurşun kalem çizgi kalınlıkları */
export const stroke = {
  hair: 0.9,
  thin: 1.3,
  base: 1.8,
  bold: 2.4,
  heavy: 3.2,
} as const;

/** Sert (yumuşatılmamış) kalem gölgesi */
export const shadow = {
  offset: { x: 3.5, y: 4.5 },
  offsetLg: { x: 5, y: 6 },
  opacity: 0.1,
  opacityLg: 0.14,
} as const;

export const durations = {
  fast: 140,
  base: 220,
  slow: 380,
  draw: 520,
} as const;

/** Deterministik çizim için sabit tohumlar */
export const seeds = {
  card: 7,
  button: 13,
  input: 21,
  switch: 34,
  chip: 41,
  sheet: 58,
} as const;
