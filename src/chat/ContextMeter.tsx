/**
 * The native Context Meter: beUI's badge and card over the text the gateway's
 * `/context` command printed. It never invents numbers - when the output has no
 * percentage or token pair it renders the raw body in the same card.
 */

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AnimatedBadge } from '../components/animated-badge/index.ts';
import { Card } from '../components/card/index.ts';
import { TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import { parseContextUsage } from './contextUsage.ts';

const compact = (value: number) => (value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}m` : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value));

export function ContextMeter({ text }: { text: string }) {
  const t = useTokens();
  const usage = useMemo(() => parseContextUsage(text), [text]);
  const status = !usage ? 'neutral' : usage.percent >= 90 ? 'danger' : usage.percent >= 70 ? 'warning' : 'info';
  const body = text.replace(/^\/(?:context|ctx)\b\s*/i, '').trim();

  return (
    <Card variant="muted" size="compact" className="my-2 gap-3 rounded-2xl">
      <View style={styles.head}>
        <Text style={[TYPE.label, { color: t.uiTextPrimary, flex: 1 }]}>Context</Text>
        <AnimatedBadge status={status} size="sm">
          {usage ? `${Math.round(usage.percent)}%` : 'n/a'}
        </AnimatedBadge>
      </View>
      {usage ? (
        <>
          <View style={[styles.track, { backgroundColor: t.uiBgTertiary }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${Math.max(2, usage.percent)}%`,
                  backgroundColor: usage.percent >= 90 ? t.dtDestructive : usage.percent >= 70 ? t.uiYellow : t.uiAccent,
                },
              ]}
            />
          </View>
          <Text style={[TYPE.caption, { color: t.uiTextTertiary, fontVariant: ['tabular-nums'] }]}>
            {usage.used !== null && usage.total !== null
              ? `${compact(usage.used)} / ${compact(usage.total)} tokens`
              : 'Usage reported by the gateway'}
          </Text>
        </>
      ) : null}
      {body ? (
        <Text selectable style={[TYPE.caption, { color: t.uiTextSecondary }]} numberOfLines={12}>
          {body}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
