/**
 * Inline audio (expo-audio) as a native voice note: a round play/pause button,
 * a seekable waveform whose played bars take the accent, and the elapsed and
 * total time underneath. The browser's `<audio controls>` has no RN equivalent,
 * so this is the same panel read as a message attachment.
 */

import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import { Codicon } from '../../ui/Codicon.tsx';
import { useTokens } from '../../ui/tokens.ts';
import { formatClock, mediaName } from '../media.ts';
import type { PlaybackSource } from '../mediaResolver.ts';
import { FileCard } from './FileCard.tsx';
import { usePlaybackSource } from './useMedia.ts';

const BARS = 44;
const WAVE_HEIGHT = 34;
const SEEK_STEP = 10;

/** stable pseudo-random bar heights for one source, so the waveform never reshuffles on a re-render */
function barHeights(seed: string, count: number): number[] {
  let state = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) state = Math.imul(state ^ seed.charCodeAt(index), 0x01000193) >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  return Array.from({ length: count }, () => 0.22 + random() * 0.78);
}

function Controls({ source, name }: { source: PlaybackSource; name: string }) {
  const t = useTokens();
  const audio = useMemo(() => ({ uri: source.uri, headers: source.headers }), [source.uri, source.headers]);
  const player = useAudioPlayer(audio);
  const status = useAudioPlayerStatus(player);
  const [track, setTrack] = useState(0);
  const bars = useMemo(() => barHeights(source.uri, BARS), [source.uri]);

  useEffect(() => {
    if (status.didJustFinish) {
      void player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const progress = status.duration > 0 ? Math.min(1, Math.max(0, status.currentTime / status.duration)) : 0;
  const played = Math.round(progress * BARS);
  const toggle = () => (status.playing ? player.pause() : player.play());
  const seekTo = (seconds: number) => {
    if (status.duration > 0) void player.seekTo(Math.min(status.duration, Math.max(0, seconds)));
  };
  const seekAt = (x: number) => {
    if (track > 0) seekTo((Math.min(1, Math.max(0, x / track))) * status.duration);
  };

  return (
    <View style={styles.note}>
      <Pressable
        onPress={toggle}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause' : 'Play'}
        style={[styles.button, { backgroundColor: t.uiAccent }]}
      >
        <Codicon name={status.playing ? 'debug-pause' : 'play'} size={18} color={t.dtBackground} />
      </Pressable>
      <View style={styles.body}>
        <Pressable
          onLayout={(event) => setTrack(event.nativeEvent.layout.width)}
          onPress={(event) => seekAt(event.nativeEvent.locationX)}
          accessibilityRole="adjustable"
          accessibilityLabel="Seek"
          accessibilityValue={{ min: 0, max: Math.round(status.duration), now: Math.round(status.currentTime) }}
          accessibilityActions={[
            { name: 'increment', label: 'Seek forward' },
            { name: 'decrement', label: 'Seek backward' },
          ]}
          onAccessibilityAction={(event) =>
            seekTo(status.currentTime + (event.nativeEvent.actionName === 'increment' ? SEEK_STEP : -SEEK_STEP))
          }
          style={styles.waveHit}
        >
          <View style={styles.wave}>
            {bars.map((height, index) => (
              <View
                key={index}
                style={[
                  styles.bar,
                  {
                    height: Math.max(3, height * WAVE_HEIGHT),
                    backgroundColor: index < played ? t.uiAccent : t.uiTextQuaternary,
                  },
                ]}
              />
            ))}
          </View>
        </Pressable>
        <View style={styles.meta}>
          <Text numberOfLines={1} style={{ flex: 1, color: t.uiTextSecondary, fontSize: t.type.caption }}>
            {name}
          </Text>
          <Text style={{ color: t.uiTextTertiary, fontSize: t.type.tool, fontVariant: ['tabular-nums'] }}>
            {formatClock(status.currentTime)} / {formatClock(status.duration)}
          </Text>
        </View>
      </View>
    </View>
  );
}

function AudioCardImpl({ path }: { path: string }) {
  const t = useTokens();
  const source = usePlaybackSource(path);
  const name = mediaName(path);

  if (source.status === 'failed') return <FileCard path={path} />;

  return (
    <View style={[styles.panel, { borderColor: t.uiStrokeTertiary, backgroundColor: t.uiBgTertiary, borderRadius: t.radius['3xl'] }]}>
      {source.status === 'ready' ? (
        <Controls source={source.value} name={name} />
      ) : (
        <>
          <Text numberOfLines={1} style={[styles.name, { color: t.uiTextSecondary, fontSize: t.type.caption }]}>
            {name}
          </Text>
          <Text style={{ color: t.uiTextTertiary, fontSize: t.type.caption }}>{`Loading ${name}…`}</Text>
        </>
      )}
    </View>
  );
}

export const AudioCard = memo(AudioCardImpl);

const styles = StyleSheet.create({
  panel: { borderWidth: StyleSheet.hairlineWidth, padding: 12, marginVertical: 8, maxWidth: 448 },
  name: { fontWeight: '500', marginBottom: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0 },
  waveHit: { height: WAVE_HEIGHT, justifyContent: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2, height: WAVE_HEIGHT },
  bar: { flex: 1, minWidth: 2, borderRadius: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
});
