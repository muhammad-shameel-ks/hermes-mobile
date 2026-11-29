/**
 * Small pieces the Files, preview and Review screens share: header actions, the
 * preview's empty state (desktop `PreviewEmptyState`), its mode switcher, a toast
 * and a loading line. Chrome is beUI's ButtonRoot, Card, Alert, Tabs and Loader
 * on the native scale; only the file's own content stays a plain Text/View.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Alert, AlertContent, AlertDescription, AlertIcon } from '../components/alert/index.ts';
import { Button } from '../components/button/index.ts';
import { ButtonRoot } from '../components/button/button.tsx';
import { Loader } from '../components/loader/index.ts';
import { Tabs, TabsList, TabsTrigger } from '../components/tabs/index.ts';
import { mixPct } from '../ui/color.ts';
import { ROUND, SPACE, TOUCH, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import { Codicon, type CodiconName } from '../ui/Codicon.tsx';
import { SectionCard } from '../ui/beui/primitives.tsx';

export function HeaderAction({ icon, label, onPress, busy, disabled }: { icon: CodiconName; label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const t = useTokens();
  return (
    <ButtonRoot
      variant="ghost"
      size="icon"
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={label}
      style={styles.headerAction}
    >
      {busy ? <Loader variant="spinner" size={16} color={t.uiTextTertiary} label={label} /> : <Codicon name={icon} size={18} color={t.uiTextSecondary} />}
    </ButtonRoot>
  );
}

export function Loading({ label }: { label: string }) {
  const t = useTokens();
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <Loader variant="spinner" size={28} color={t.uiTextTertiary} label={label} />
      <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.md }]}>{label}</Text>
    </View>
  );
}

export function ErrorBanner({ text }: { text: string }) {
  const t = useTokens();
  return (
    <Alert
      variant="destructive"
      accessibilityRole="alert"
      style={[styles.banner, { borderBottomColor: mixPct(t.dtDestructive, 0.2, 'transparent') }]}
    >
      <AlertIcon />
      <AlertContent>
        <AlertDescription style={[TYPE.caption, { color: t.dtDestructive }]}>{text}</AlertDescription>
      </AlertContent>
    </Alert>
  );
}

type EmptyAction = { label: string; onPress: () => void; disabled?: boolean };

/** desktop `PreviewEmptyState`: the cube, a title, a body, one action and one text link. */
export function EmptyState({
  title,
  body,
  primary,
  secondary,
  tone = 'neutral',
}: {
  title: string;
  body?: ReactNode;
  primary?: EmptyAction;
  secondary?: EmptyAction;
  tone?: 'neutral' | 'warning';
}) {
  const t = useTokens();
  const warning = tone === 'warning';
  const cube = warning ? mixPct(t.uiYellow, 0.7, 'transparent') : mixPct(t.dtForeground, 0.35, 'transparent');
  return (
    <View style={styles.center}>
      <SectionCard style={styles.emptyCard}>
        <View style={styles.emptyBody}>
          <Svg width={64} height={64} viewBox="0 0 64 64" accessible={false}>
            <Path d="M32 5 56 18.5v27L32 59 8 45.5v-27L32 5Z" fill="none" stroke={cube} strokeLinejoin="round" strokeWidth={1.25} />
            <Path d="M8 18.5 32 32l24-13.5M32 32v27" fill="none" stroke={cube} strokeLinejoin="round" strokeWidth={1.25} />
            <Path d="M20 11.75 44 25.25" fill="none" stroke={cube} strokeOpacity={0.45} strokeWidth={0.9} />
          </Svg>
          <Text style={[TYPE.row, { color: t.uiTextPrimary, marginTop: SPACE.lg, textAlign: 'center' }]}>{title}</Text>
          {body ? (
            <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.sm, textAlign: 'center' }]}>{body}</Text>
          ) : null}
          {primary ? (
            <Button variant="secondary" size="md" onPress={primary.onPress} disabled={primary.disabled} style={styles.emptyAction}>
              {primary.label}
            </Button>
          ) : null}
          {secondary ? (
            <Pressable
              onPress={secondary.onPress}
              disabled={secondary.disabled}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [(pressed || secondary.disabled) && { opacity: 0.5 }]}
            >
              <Text style={[TYPE.micro, { color: t.uiTextTertiary, marginTop: SPACE.md, textDecorationLine: 'underline' }]}>{secondary.label}</Text>
            </Pressable>
          ) : null}
        </View>
      </SectionCard>
    </View>
  );
}

/** desktop `PreviewModeSwitcher`: SOURCE / PREVIEW / DIFF as beUI underline tabs. */
export function ModeSwitcher<T extends string>({
  modes,
  active,
  labels,
  onSelect,
  trailing,
}: {
  modes: readonly T[];
  active: T;
  labels: Record<T, string>;
  onSelect: (mode: T) => void;
  trailing?: ReactNode;
}) {
  if (modes.length < 2 && !trailing) return null;
  return (
    <View style={styles.modes}>
      {modes.length > 1 ? (
        <Tabs value={active} onValueChange={(next) => onSelect(next as T)} variant="underline">
          <TabsList>
            {modes.map((mode) => (
              <TabsTrigger key={mode} value={mode}>
                {labels[mode]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}
      {trailing}
    </View>
  );
}

export type ToastApi = { show: (text: string, tone?: 'success' | 'error') => void; node: ReactNode };

/** A bottom pill that clears itself, for the outcome of an action (the dashboard's toasts). */
/** `lift` raises the toast clear of chrome pinned to the bottom edge */
export function useToast(lift = 0): ToastApi {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; text: string; tone: 'success' | 'error' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const nextId = useRef(1);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    clearTimeout(timer.current);
    setToast({ id: nextId.current++, text, tone });
    timer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const node = toast ? (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(160)}
      exiting={FadeOutDown.duration(160)}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          bottom: insets.bottom + 16 + lift,
          backgroundColor: t.uiBgElevated,
          borderColor: toast.tone === 'error' ? mixPct(t.dtDestructive, 0.4, 'transparent') : t.uiStrokeSecondary,
          borderRadius: ROUND.control,
        },
      ]}
    >
      <Text style={[TYPE.caption, { color: toast.tone === 'error' ? t.dtDestructive : t.uiTextPrimary }]}>{toast.text}</Text>
    </Animated.View>
  ) : null;

  return { show, node };
}

const styles = StyleSheet.create({
  headerAction: { width: TOUCH, height: TOUCH },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xxl, paddingVertical: SPACE.xxxl },
  banner: {
    borderRadius: 0,
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  emptyCard: { width: '100%', maxWidth: 360 },
  emptyBody: { alignItems: 'center', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.xxl },
  emptyAction: { marginTop: SPACE.lg, alignSelf: 'stretch' },
  modes: { paddingHorizontal: SPACE.md },
  toast: { position: 'absolute', left: SPACE.lg, right: SPACE.lg, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderWidth: StyleSheet.hairlineWidth, elevation: 6 },
});
