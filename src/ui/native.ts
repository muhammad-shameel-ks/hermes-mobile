/**
 * The phone's native visual scale: a large-title screen hierarchy, a 16-point
 * reading size, 4-point spacing and the card and control radii the Android
 * settings references use. Colours stay in `tokens.ts`; beUI components read
 * the same values through the Uniwind bridge.
 */

import type { TextStyle } from 'react-native';

export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const ROUND = { control: 14, card: 20, sheet: 24, pill: 999 } as const;

export const PAGE_INSET = 20;
export const TOUCH = 48;
export const ROW_MIN_HEIGHT = 60;

type TypeStyle = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'>;

export const TYPE: Record<'display' | 'screen' | 'title' | 'section' | 'row' | 'body' | 'label' | 'caption' | 'micro', TypeStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.6 },
  screen: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.2 },
  section: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  row: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
};
