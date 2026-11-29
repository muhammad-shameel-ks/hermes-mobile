/**
 * An `image_generate` call as the image it made. While it runs, beUI's Image
 * Generation holds the requested shape with its dot lattice and status; once the
 * image lands MediaImage replaces it and opens the lightbox on tap.
 */

import { memo, useEffect, useState, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ImageGenerationProps } from '../../components/image-generation/index.ts';
import { useTokens } from '../../ui/tokens.ts';
import { generatedImageDimensionsFromResult, generatedImageFromResult } from '../generatedImage.ts';
import type { ToolPart } from '../transcript.ts';
import { MediaImage } from './MediaImage.tsx';

const ASPECT_HINTS: Record<string, number> = { landscape: 16 / 9, square: 1, portrait: 9 / 16 };

const hintedRatio = (aspect?: string) => ASPECT_HINTS[String(aspect ?? '').toLowerCase().trim()] ?? ASPECT_HINTS.landscape;

const stringArg = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** whether this call has an image card to show, rather than the generic row */
export const hasGeneratedImage = (tool: ToolPart): boolean => tool.status === 'running' || generatedImageFromResult(tool.result) !== null;

function GeneratedImageCardImpl({ tool }: { tool: ToolPart }) {
  const t = useTokens();
  const ratio = hintedRatio(stringArg(tool.args.aspect_ratio));
  const image = tool.status === 'running' ? null : generatedImageFromResult(tool.result);
  // Skia loads when the first image starts generating, not with the chat.
  const [Field, setField] = useState<ComponentType<ImageGenerationProps> | null>(null);
  useEffect(() => {
    if (image || Field) return;
    const load = () => require('../../components/image-generation/index.ts') as { ImageGeneration: ComponentType<ImageGenerationProps> };
    try {
      setField(() => load().ImageGeneration);
    } catch {
      // a failed native load leaves the plain frame below
    }
  }, [image, Field]);
  if (!image) {
    return (
      <View style={styles.wrap}>
        {Field ? (
          <Field
            status="generating"
            aspectRatio={ratio}
            prompt={stringArg(tool.args.prompt)}
            resolution={stringArg(tool.args.resolution) ?? ''}
            size="fluid"
          />
        ) : (
          <View style={[styles.fallback, { aspectRatio: ratio, borderRadius: t.radius['2xl'], backgroundColor: t.uiBgTertiary }]} />
        )}
      </View>
    );
  }
  return <MediaImage src={image} alt="Generated image" dims={generatedImageDimensionsFromResult(tool.result)} hintRatio={ratio} radius={t.radius['2xl']} />;
}

export const GeneratedImageCard = memo(GeneratedImageCardImpl);

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 420, marginVertical: 8 },
  fallback: { width: '100%', opacity: 0.6 },
});
