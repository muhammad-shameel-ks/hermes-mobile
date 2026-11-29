/**
 * The app's beUI composition layer: the primitives beUI does not ship (a
 * grouped settings card, a large-title header, a touch row) built from its
 * Card/Button/motion vocabulary so the native surfaces stay consistent.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useResolveClassNames } from 'uniwind';

import { Card } from '../../components/card/index.ts';
import { Button } from '../../components/button/index.ts';
import { Codicon, type CodiconName } from '../Codicon.tsx';
import { useTokens } from '../tokens.ts';
import { PAGE_INSET, ROUND, ROW_MIN_HEIGHT, SPACE, TYPE, TOUCH } from '../native.ts';

/** The foreground shades beUI variables resolve to, for SVG glyphs and native styles. */
export function useBeuiColors() {
  const foreground = useResolveClassNames('text-foreground');
  const muted = useResolveClassNames('text-muted');
  const primary = useResolveClassNames('text-primary');
  const surface = useResolveClassNames('bg-surface');
  const background = useResolveClassNames('bg-background');
  return {
    foreground: foreground.color as string | undefined,
    muted: muted.color as string | undefined,
    primary: primary.color as string | undefined,
    surface: surface.backgroundColor as string | undefined,
    background: background.backgroundColor as string | undefined,
  };
}

export function LargeHeader({
  title,
  subtitle,
  leading,
  trailing,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const colors = useBeuiColors();
  return (
    <View style={styles.header}>
      {leading ? <View style={styles.headerBar}>{leading}</View> : null}
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[TYPE.screen, { color: colors.foreground, flex: 1 }]}>
          {title}
        </Text>
        {trailing ? <View style={styles.headerTrail}>{trailing}</View> : null}
      </View>
      {subtitle ? (
        <Text style={[TYPE.caption, { color: colors.muted, marginTop: 2 }]} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  color,
}: {
  icon: CodiconName;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const t = useTokens();
  const colors = useBeuiColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.55 }]}
    >
      <Codicon name={icon} size={22} color={color ?? colors.foreground ?? t.uiTextPrimary} />
    </Pressable>
  );
}

/** A grouped settings card: the reference's rounded surface holding rows with inset separators. */
export function SectionCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Card variant="muted" size="compact" className="gap-0 overflow-hidden py-0" style={[styles.card, style]}>
      {children}
    </Card>
  );
}

export function SectionHeader({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  const colors = useBeuiColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[TYPE.section, { color: colors.muted, flex: 1 }]}>{children}</Text>
      {trailing}
    </View>
  );
}

export function RowDivider({ inset = 52 }: { inset?: number }) {
  const t = useTokens();
  return <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: t.uiStrokeSecondary }} />;
}

export function NativeRow({
  icon,
  title,
  description,
  value,
  trailing,
  onPress,
  destructive,
  disabled,
  chevron = true,
}: {
  icon?: CodiconName;
  title: string;
  description?: string;
  value?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  chevron?: boolean;
}) {
  const t = useTokens();
  const colors = useBeuiColors();
  const ink = destructive ? t.dtDestructive : (colors.foreground ?? t.uiTextPrimary);
  const iconInk = destructive ? t.dtDestructive : (colors.muted ?? t.uiTextSecondary);
  const body = (
    <>
      {icon ? (
        <View style={styles.rowIcon}>
          <Codicon name={icon} size={21} color={iconInk} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text style={[TYPE.row, { color: ink }]} numberOfLines={1}>
          {title}
        </Text>
        {description ? (
          <Text style={[TYPE.caption, { color: colors.muted, marginTop: 2 }]} numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[TYPE.label, { color: colors.muted }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {chevron && onPress ? <Codicon name="chevron-right" size={16} color={t.uiTextQuaternary} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      android_ripple={{ color: t.uiRowActiveBackground }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.uiRowActiveBackground }, disabled && { opacity: 0.5 }]}
    >
      {body}
    </Pressable>
  );
}

export function PrimaryButton({ label, onPress, icon, disabled }: { label: string; onPress: () => void; icon?: CodiconName; disabled?: boolean }) {
  return (
    <Button variant="primary" size="md" onPress={onPress} disabled={disabled} startIcon={icon ? (props) => <Codicon name={icon} size={props.size} color={props.color as string} /> : undefined}>
      {label}
    </Button>
  );
}

export function ScreenBody({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.screenBody, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.sm, paddingBottom: SPACE.md },
  headerBar: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH, marginBottom: SPACE.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  headerLead: { flex: 1, alignItems: 'flex-start' },
  headerTrail: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  iconButton: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: ROUND.card, borderWidth: StyleSheet.hairlineWidth },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingHorizontal: SPACE.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: ROW_MIN_HEIGHT,
    paddingHorizontal: SPACE.lg,
  },
  rowIcon: { width: 26, alignItems: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  screenBody: { flex: 1, paddingHorizontal: PAGE_INSET },
});
