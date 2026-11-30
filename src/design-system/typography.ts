import type { TextStyle } from 'react-native';

import { fontFamily } from './fonts';

export type TypeScale = {
  display: TextStyle;
  title: TextStyle;
  heading: TextStyle;
  subheading: TextStyle;
  body: TextStyle;
  bodyStrong: TextStyle;
  label: TextStyle;
  number: TextStyle;
  numberHero: TextStyle;
  caption: TextStyle;
  captionItalic: TextStyle;
  /** Kâğıt üstüne yazılmış küçük not */
  note: TextStyle;
};

export const type: TypeScale = {
  display: { fontFamily: fontFamily.display, fontSize: 46, lineHeight: 50, letterSpacing: 0.2 },
  title: { fontFamily: fontFamily.display, fontSize: 34, lineHeight: 38 },
  heading: { fontFamily: fontFamily.heading, fontSize: 22, lineHeight: 28 },
  subheading: { fontFamily: fontFamily.displayLight, fontSize: 22, lineHeight: 26 },
  body: { fontFamily: fontFamily.body, fontSize: 17, lineHeight: 24 },
  bodyStrong: { fontFamily: fontFamily.body, fontSize: 18, lineHeight: 25 },
  label: {
    fontFamily: fontFamily.label,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  number: { fontFamily: fontFamily.number, fontSize: 22, lineHeight: 26 },
  numberHero: { fontFamily: fontFamily.heading, fontSize: 44, lineHeight: 46, letterSpacing: -1 },
  caption: { fontFamily: fontFamily.caption, fontSize: 12.5, lineHeight: 17 },
  captionItalic: { fontFamily: fontFamily.captionItalic, fontSize: 12.5, lineHeight: 17 },
  note: { fontFamily: fontFamily.displayLight, fontSize: 16, lineHeight: 19 },
};
