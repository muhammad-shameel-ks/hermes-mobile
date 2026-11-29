/**
 * The phone's bottom navigation: the four root destinations, with the active
 * icon in a tinted pill and a 48-point target per item. Drill-ins and sheets
 * still push over the whole shell, so the bar stays a root-level pattern.
 */

import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Codicon, type CodiconName } from '../ui/Codicon.tsx';
import { TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';

export type ShellTab = 'chats' | 'review' | 'files' | 'settings';

const ITEMS: ReadonlyArray<{ id: ShellTab; label: string; icon: CodiconName }> = [
  { id: 'chats', label: 'Chats', icon: 'comment' },
  { id: 'review', label: 'Review', icon: 'diff' },
  { id: 'files', label: 'Files', icon: 'folder' },
  { id: 'settings', label: 'Settings', icon: 'settings-gear' },
];

export const TabBar = memo(function TabBar({ tab, onTab }: { tab: ShellTab; onTab: (tab: ShellTab) => void }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: t.uiBgChrome,
          borderTopColor: t.uiStrokeSecondary,
        },
      ]}
    >
      {ITEMS.map((item) => {
        const active = item.id === tab;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync().catch(() => {});
              onTab(item.id);
            }}
            style={styles.item}
          >
            <View style={[styles.iconPill, active && { backgroundColor: t.uiBgTertiary }]}>
              <Codicon name={item.icon} size={21} color={active ? t.uiTextPrimary : t.uiTextTertiary} />
            </View>
            <Text style={[TYPE.micro, { color: active ? t.uiTextPrimary : t.uiTextTertiary, fontWeight: active ? '600' : '500' }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  item: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48, justifyContent: 'center' },
  iconPill: { minWidth: 48, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
