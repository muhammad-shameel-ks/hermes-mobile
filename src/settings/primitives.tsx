/**
 * The settings page's building blocks: grouped native cards, the large section
 * heading, list and toggle rows, the segmented control, detail lines and the
 * button variants. Controls are beUI's Switch, Tabs (segment) and Button so the
 * settings surfaces share the native app's motion and press feedback. Colours
 * come from the tokens; spacing, type and radii come from the native scale.
 */

import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, StatefulButton } from '../components/button/index.ts';
import { Switch } from '../components/switch/index.ts';
import { Tabs, TabsList, TabsTrigger } from '../components/tabs/index.ts';
import { RowDivider, SectionCard, SectionHeader } from '../ui/beui/primitives.tsx';
import { Codicon, type CodiconName } from '../ui/Codicon.tsx';
import { PAGE_INSET, ROUND, ROW_MIN_HEIGHT, SPACE, TYPE } from '../ui/native.ts';
import { MONO, useTokens } from '../ui/tokens.ts';
import { usePullRefresh } from '../ui/usePullRefresh.tsx';

/** `SettingsContent`: the scrolling page body */
export function SettingsContent({ children, refreshing, onRefresh }: { children: ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const insets = useSafeAreaInsets();
  const pull = usePullRefresh({ refreshing: refreshing ?? false, onRefresh: onRefresh ?? (() => undefined), enabled: onRefresh !== undefined });
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={{ paddingHorizontal: PAGE_INSET, paddingTop: SPACE.sm, paddingBottom: Math.max(insets.bottom, SPACE.md) + SPACE.xxxl }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? pull.refreshControl : undefined}
      onScroll={onRefresh ? pull.track : undefined}
      scrollEventThrottle={onRefresh ? 16 : undefined}
    >
      {onRefresh ? pull.header : null}
      {children}
    </ScrollView>
  );
}

/** Rows in a grouped card get an inset hairline between them, fragments included. */
function withDividers(children: ReactNode): ReactNode[] {
  const rows: ReactNode[] = [];
  const visit = (node: ReactNode) => {
    Children.forEach(node, (child) => {
      if (child == null || typeof child === 'boolean') return;
      if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
        visit(child.props.children);
        return;
      }
      if (rows.length > 0) rows.push(<RowDivider key={`divider-${rows.length}`} inset={SPACE.lg} />);
      const bare = isValidElement(child) && (child.type === Text || child.type === View);
      rows.push(bare ? <View key={`block-${rows.length}`} style={styles.cardText}>{child}</View> : child);
    });
  };
  visit(children);
  return rows;
}

/** `SettingsSection`: a muted section label over one grouped card of rows */
export function SettingsSection({
  title,
  meta,
  aside,
  children,
}: {
  title: string;
  icon?: CodiconName;
  meta?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const trailing = meta || aside ? (
    <View style={styles.headerTrailing}>
      {meta ? <Pill>{meta}</Pill> : null}
      {aside}
    </View>
  ) : undefined;
  return (
    <View style={styles.section}>
      <SectionHeader trailing={trailing}>{title}</SectionHeader>
      <SectionCard>{withDividers(children)}</SectionCard>
    </View>
  );
}

/** `ListRow`: title and description, with the control under them */
export function ListRow({
  title,
  description,
  hint,
  action,
  onPress,
  trailing,
  disabled,
  icon,
}: {
  title: ReactNode;
  description?: ReactNode;
  hint?: string;
  action?: ReactNode;
  onPress?: () => void;
  trailing?: ReactNode;
  disabled?: boolean;
  icon?: CodiconName;
}) {
  const t = useTokens();
  const body = (
    <>
      {icon ? (
        <View style={styles.rowIcon}>
          <Codicon name={icon} size={22} color={t.uiTextSecondary} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text style={[TYPE.row, { color: t.uiTextPrimary }]}>{title}</Text>
        {description ? (
          <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: 2 }]}>{description}</Text>
        ) : null}
        {hint ? <Text style={[TYPE.micro, { color: t.uiTextQuaternary, fontFamily: MONO, marginTop: 4 }]}>{hint}</Text> : null}
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      android_ripple={disabled ? undefined : { color: t.uiRowActiveBackground }}
      style={({ pressed }) => [styles.row, pressed && !disabled && { backgroundColor: t.uiRowActiveBackground }, disabled && { opacity: 0.5 }]}
    >
      {body}
    </Pressable>
  );
}

/** `ToggleRow`: the one boolean row, a beUI Switch beside the title and description */
export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <ListRow
      title={label}
      description={description}
      trailing={
        <Switch
          checked={checked}
          disabled={disabled}
          accessibilityLabel={label}
          onCheckedChange={(on) => {
            void Haptics.selectionAsync().catch(() => {});
            onChange(on);
          }}
        />
      }
    />
  );
}

/** `SegmentedControl`: beUI's segment tabs, for a short closed choice */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.segmentWrap, disabled && styles.disabled]}>
      <Tabs
        value={value}
        onValueChange={(next) => {
          const option = options.find((entry) => entry.id === next);
          if (!option || option.id === value) return;
          void Haptics.selectionAsync().catch(() => {});
          onChange(option.id);
        }}
        variant="segment"
        disableAnimation={disabled}
        style={styles.tabs}
      >
        <TabsList>
          {options.map((option) => (
            <TabsTrigger key={option.id} value={option.id} disabled={disabled}>
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </View>
  );
}

/** a label and a value on one line, as the desktop's version details */
export function DetailRow({ label, value, mono, onPress }: { label: string; value: string; mono?: boolean; onPress?: () => void }) {
  const t = useTokens();
  const text = (
    <Text
      selectable={!onPress}
      style={[
        styles.detailValue,
        TYPE.label,
        { color: onPress ? t.uiAccent : t.uiTextPrimary },
        mono && { fontFamily: MONO, fontSize: 13, lineHeight: 18 },
      ]}
    >
      {value}
    </Text>
  );
  return (
    <View style={styles.detail}>
      <Text style={[TYPE.label, { color: t.uiTextTertiary }]}>{label}</Text>
      {onPress ? (
        <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={styles.detailValue}>
          {text}
        </Pressable>
      ) : (
        text
      )}
    </View>
  );
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'success' | 'destructive' }) {
  const t = useTokens();
  const color = tone === 'success' ? t.uiSuccess : tone === 'destructive' ? t.dtDestructive : t.uiTextSecondary;
  return (
    <View style={[styles.pill, { backgroundColor: t.uiBgSecondary, borderRadius: ROUND.pill }]}>
      <Text style={[TYPE.micro, { color }]}>{children}</Text>
    </View>
  );
}

export type ButtonVariant = 'default' | 'secondary' | 'ghost' | 'destructive';

/** beUI's Button in the settings' four variants */
export function ActionButton({
  label,
  onPress,
  variant = 'default',
  icon,
  busy,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: CodiconName;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTokens();
  const beuiVariant = variant === 'secondary' ? 'secondary' : variant === 'ghost' ? 'ghost' : 'primary';
  const fill: StyleProp<ViewStyle> = variant === 'destructive' ? [{ backgroundColor: t.dtDestructive }, style] : style;
  const startIcon = icon
    ? (props: { size: number; color: ColorValue | undefined }) => (
        <Codicon name={icon} size={props.size} color={typeof props.color === 'string' ? props.color : t.uiTextPrimary} />
      )
    : undefined;
  if (busy) {
    return (
      <StatefulButton variant={beuiVariant} size="md" state="loading" loadingText={label} disabled={disabled} onPress={onPress} style={fill}>
        {label}
      </StatefulButton>
    );
  }
  return (
    <Button variant={beuiVariant} size="md" disabled={disabled} onPress={onPress} style={fill} startIcon={startIcon}>
      {label}
    </Button>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginBottom: SPACE.xxl },
  headerTrailing: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  cardText: { paddingHorizontal: SPACE.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: ROW_MIN_HEIGHT, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  rowIcon: { width: 26, alignItems: 'center' },
  rowText: { flex: 1, minWidth: 0 },
  trailing: { flexShrink: 0 },
  action: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.sm },
  detail: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.lg, minHeight: 48, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
  detailValue: { flex: 1, textAlign: 'right' },
  pill: { paddingHorizontal: SPACE.sm, paddingVertical: 2 },
  segmentWrap: { alignSelf: 'flex-start', maxWidth: '100%' },
  tabs: { maxWidth: '100%' },
  disabled: { opacity: 0.5 },
});
