/**
 * Bottom sheets: a list of actions, and a container for short forms. The surface
 * is beUI's Card, so the sheet follows the skin and the Uniwind theme; rows keep
 * the 48-point touch target and Android ripple.
 */

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '../components/card/index.ts';
import { TYPE } from './native.ts';
import { useTokens } from './tokens.ts';

export type SheetAction = { label: string; onPress: () => void; destructive?: boolean; detail?: string };

export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} onPress={onClose} accessibilityLabel="Close" />
        <Card
          variant="muted"
          size="compact"
          className="gap-0 rounded-t-3xl border-x-0 border-b-0 pt-2"
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          accessibilityViewIsModal
        >
          <View style={[styles.grabber, { backgroundColor: t.uiStrokePrimary }]} />
          {children}
        </Card>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ActionSheet({
  visible,
  title,
  subtitle,
  actions,
  onClose,
}: {
  visible: boolean;
  title?: string;
  subtitle?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const t = useTokens();
  return (
    <Sheet visible={visible} onClose={onClose}>
      {title ? (
        <View style={styles.header}>
          <Text style={[TYPE.section, { color: t.uiTextPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: 2 }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {actions.map((action) => (
        <Pressable
          key={action.label}
          onPress={() => {
            onClose();
            action.onPress();
          }}
          accessibilityRole="button"
          android_ripple={{ color: t.uiRowActiveBackground }}
          style={({ pressed }) => [styles.action, pressed && { backgroundColor: t.uiRowActiveBackground }]}
        >
          <Text style={[TYPE.row, { color: action.destructive ? t.dtDestructive : t.uiTextPrimary }]}>{action.label}</Text>
          {action.detail ? <Text style={[TYPE.caption, { color: t.uiTextTertiary }]}>{action.detail}</Text> : null}
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 8 },
  header: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 20 },
});
