/**
 * The desktop's glyph spinner, now the beUI Loader's frame-set variants: `braille`
 * is the ascii-braille cycle, `breathe` the dot-matrix wave. The adapter keeps the
 * old call sites' shape (a fixed size box, the tertiary default ink).
 */

import { memo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { Loader, type LoaderVariant } from '../../components/loader/index.ts';
import { useTokens } from '../tokens.ts';
export type GlyphSpinnerName = 'braille' | 'breathe';

const VARIANTS: Record<GlyphSpinnerName, LoaderVariant> = {
  braille: 'ascii-braille',
  breathe: 'dot-matrix',
};

export type GlyphSpinnerProps = {
  spinner?: GlyphSpinnerName;
  /** font size and cell size in dp */
  size?: number;
  color?: string;
  /** hold still while staying mounted, for a caller fading it out */
  paused?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
};

function GlyphSpinnerImpl({ spinner = 'braille', size = 12, color, label = 'Loading', style }: GlyphSpinnerProps) {
  const t = useTokens();
  return (
    <Loader
      variant={VARIANTS[spinner]}
      size={size}
      color={color ?? t.uiTextTertiary}
      label={label}
      style={[{ width: size, height: size, alignSelf: 'auto' }, style]}
    />
  );
}

export const GlyphSpinner = memo(GlyphSpinnerImpl);
