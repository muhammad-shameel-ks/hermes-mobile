/**
 * The board's pickers and its bulk bar: the board switcher with "New board…" (desktop `board-switcher.tsx`,
 * name and slug only), the filter sheet (desktop `FilterMenu`: profile, tenant, archived, Running grouped by
 * profile) and the floating selection bar (desktop `SelectionBar`: move, assign, archive, delete).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Alert, AlertContent, AlertDescription, AlertIcon } from '../../components/alert/index.ts';
import { Button, StatefulButton } from '../../components/button/index.ts';
import { ButtonRoot } from '../../components/button/button.tsx';
import { Card } from '../../components/card/index.ts';
import { Input } from '../../components/input/index.ts';
import { Loader } from '../../components/loader/index.ts';
import { Switch } from '../../components/switch/index.ts';
import { Codicon } from '../../ui/Codicon.tsx';
import { mixPct } from '../../ui/color.ts';
import { tick } from '../../ui/haptics.ts';
import { PAGE_INSET, ROUND, ROW_MIN_HEIGHT, SPACE, TYPE } from '../../ui/native.ts';
import { Sheet } from '../../ui/Sheet.tsx';
import { MONO, useTokens } from '../../ui/tokens.ts';
import { slugify } from '../model.ts';
import { K } from '../text.ts';
import type { BoardMeta } from '../types.ts';
import { Avatar, FieldLabel } from '../ui.tsx';

function Row({ label, detail, checked, lead, onPress }: { label: string; detail?: string; checked?: boolean; lead?: ReactNode; onPress: () => void }) {
  const t = useTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: checked }}
      android_ripple={{ color: t.uiRowActiveBackground }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.uiRowActiveBackground }]}
    >
      {lead ? <View style={styles.lead}>{lead}</View> : null}
      <Text numberOfLines={1} style={[TYPE.row, styles.rowLabel, { color: t.uiTextPrimary }]}>
        {label}
      </Text>
      {detail ? <Text style={[TYPE.caption, styles.rowDetail, { color: t.uiTextQuaternary }]}>{detail}</Text> : null}
      {checked ? <Codicon name="check" size={14} color={t.uiTextSecondary} /> : null}
    </Pressable>
  );
}

export function BoardSheet({
  visible,
  boards,
  current,
  onSelect,
  onCreate,
  onClose,
}: {
  visible: boolean;
  /** null while the list loads */
  boards: { boards: BoardMeta[]; current: string } | null;
  /** the selected slug ('' = the server's current) */
  current: string;
  onSelect: (slug: string) => void;
  /** resolves to an error message, or null once the board exists */
  onCreate: (slug: string, name: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const t = useTokens();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slug = slugify(name);
  const selected = current || boards?.current || '';

  useEffect(() => {
    if (!visible) {
      setAdding(false);
      setName('');
      setError(null);
      setBusy(false);
    }
  }, [visible]);

  const create = async () => {
    if (!slug || busy) return;
    setBusy(true);
    setError(null);
    const problem = await onCreate(slug, name.trim());
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet visible={visible} onClose={busy ? () => undefined : onClose}>
      <Text style={[TYPE.section, styles.title, { color: t.uiTextPrimary }]}>{adding ? K.newBoard : K.switchBoard}</Text>
      {adding ? (
        <View style={styles.form}>
          <Input
            autoFocus
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => void create()}
            disabled={busy}
            placeholder={K.boardNamePlaceholder}
            returnKeyType="done"
            accessibilityLabel={K.boardNamePlaceholder}
          />
          {slug ? <Text style={[TYPE.micro, styles.slug, { color: t.uiTextQuaternary }]}>{K.slug(slug)}</Text> : null}
          {error ? (
            <Alert variant="destructive" className="mt-2" accessibilityRole="alert">
              <AlertIcon />
              <AlertContent>
                <AlertDescription style={[TYPE.caption, { color: t.dtDestructive }]}>{error}</AlertDescription>
              </AlertContent>
            </Alert>
          ) : null}
          <View style={styles.buttons}>
            <Button variant="secondary" size="md" onPress={() => setAdding(false)} disabled={busy}>
              {K.cancel}
            </Button>
            <StatefulButton
              variant="primary"
              size="md"
              state={busy ? 'loading' : 'idle'}
              loadingText={K.createBoard}
              disabled={busy || !slug}
              onPress={() => void create()}
            >
              {K.createBoard}
            </StatefulButton>
          </View>
        </View>
      ) : (
        <ScrollView style={styles.list}>
          {boards ? (
            boards.boards.map((board) => (
              <Row
                key={board.slug}
                label={board.name || board.slug}
                detail={typeof board.total === 'number' ? String(board.total) : undefined}
                checked={board.slug === selected}
                lead={<Codicon name="project" size={14} color={t.uiTextTertiary} />}
                onPress={() => {
                  tick();
                  onClose();
                  // the server's current board is the bare selection, as the desktop stores it
                  onSelect(board.slug === boards.current ? '' : board.slug);
                }}
              />
            ))
          ) : (
            <View style={styles.loading}>
              <Loader variant="spinner" size={18} color={t.uiTextTertiary} label="Loading boards" />
            </View>
          )}
          <Row label={K.newBoardDots} lead={<Codicon name="add" size={14} color={t.uiTextTertiary} />} onPress={() => setAdding(true)} />
        </ScrollView>
      )}
    </Sheet>
  );
}

export function FilterSheet({
  visible,
  assignees,
  tenants,
  assignee,
  tenant,
  archived,
  groupRunning,
  onAssignee,
  onTenant,
  onArchived,
  onGroupRunning,
  onClose,
}: {
  visible: boolean;
  assignees: readonly string[];
  tenants: readonly string[];
  assignee: string;
  tenant: string;
  archived: boolean;
  groupRunning: boolean;
  onAssignee: (name: string) => void;
  onTenant: (name: string) => void;
  onArchived: (on: boolean) => void;
  onGroupRunning: (on: boolean) => void;
  onClose: () => void;
}) {
  const t = useTokens();
  const toggle = (label: string, value: boolean, onChange: (on: boolean) => void) => (
    <View style={styles.toggle}>
      <Text style={[TYPE.row, styles.toggleLabel, { color: t.uiTextPrimary }]}>{label}</Text>
      <Switch
        checked={value}
        accessibilityLabel={label}
        onCheckedChange={(on) => {
          tick();
          onChange(on);
        }}
      />
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text style={[TYPE.section, styles.title, { color: t.uiTextPrimary }]}>{K.filters}</Text>
      <ScrollView style={styles.list}>
        <View style={styles.label}>
          <FieldLabel>{K.assignee}</FieldLabel>
        </View>
        <Row label={K.allProfiles} checked={!assignee} onPress={() => onAssignee('')} />
        {assignees.map((name) => (
          <Row key={name} label={name} checked={assignee === name} lead={<Avatar name={name} size={18} />} onPress={() => onAssignee(name)} />
        ))}
        {tenants.length > 0 ? (
          <>
            <View style={styles.label}>
              <FieldLabel>{K.metaTenant}</FieldLabel>
            </View>
            <Row label={K.allTenants} checked={!tenant} onPress={() => onTenant('')} />
            {tenants.map((name) => (
              <Row key={name} label={name} checked={tenant === name} onPress={() => onTenant(name)} />
            ))}
          </>
        ) : null}
        <View style={[styles.rule, { backgroundColor: t.uiStrokeTertiary }]} />
        {toggle(K.showArchived, archived, onArchived)}
        {toggle(K.groupRunning, groupRunning, onGroupRunning)}
      </ScrollView>
    </Sheet>
  );
}

/** the bulk bar over the bottom of the board while cards are selected */
export function SelectionBar({
  count,
  busy,
  bottomInset,
  onMove,
  onAssign,
  onArchive,
  onDelete,
  onClear,
}: {
  count: number;
  busy: boolean;
  bottomInset: number;
  onMove: () => void;
  onAssign: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const t = useTokens();
  const action = (label: string, onPress: () => void, destructive = false, caret = false) => (
    <ButtonRoot
      variant="ghost"
      size="sm"
      onPress={onPress}
      disabled={busy}
      style={styles.barAction}
    >
      <Text style={[TYPE.caption, styles.barActionLabel, { color: destructive ? t.dtDestructive : t.uiTextPrimary }]}>{label}</Text>
      {caret ? <Codicon name="chevron-up" size={10} color={t.uiTextTertiary} /> : null}
    </ButtonRoot>
  );
  return (
    <View pointerEvents="box-none" style={[styles.barWrap, { bottom: bottomInset + SPACE.md }]}>
      <Card
        variant="muted"
        size="compact"
        className="gap-0 py-0"
        style={[styles.bar, { backgroundColor: t.uiBgElevated, borderColor: t.uiStrokeSecondary }]}
      >
        <View style={[styles.count, { backgroundColor: mixPct(t.dtComposerRing, 0.16, 'transparent') }]}>
          {busy ? <Loader variant="spinner" size={12} color={t.uiTextSecondary} label="Applying" /> : null}
          <Text style={[TYPE.micro, styles.countLabel, { color: t.uiTextSecondary }]}>{K.nSelected(count)}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barActions}>
          {action(K.moveToShort, onMove, false, true)}
          {action(K.assign, onAssign, false, true)}
          {action(K.archive, onArchive)}
          {action(K.delete, onDelete, true)}
        </ScrollView>
        <ButtonRoot variant="ghost" size="icon" onPress={onClear} accessibilityLabel="Clear selection" style={styles.clear}>
          <Codicon name="close" size={14} color={t.uiTextTertiary} />
        </ButtonRoot>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.xs, paddingBottom: SPACE.sm },
  list: { maxHeight: 480 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: ROW_MIN_HEIGHT, paddingHorizontal: PAGE_INSET },
  lead: { width: 20, alignItems: 'center' },
  rowLabel: { flex: 1 },
  rowDetail: { fontVariant: ['tabular-nums'] },
  label: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.md, paddingBottom: SPACE.xs },
  rule: { height: StyleSheet.hairlineWidth, marginHorizontal: PAGE_INSET, marginVertical: SPACE.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: ROW_MIN_HEIGHT, paddingHorizontal: PAGE_INSET },
  toggleLabel: { flex: 1 },
  loading: { alignItems: 'center', paddingVertical: SPACE.xl },
  form: { paddingHorizontal: PAGE_INSET, paddingBottom: SPACE.sm, gap: SPACE.sm },
  slug: { fontFamily: MONO, paddingHorizontal: SPACE.xs },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACE.sm, marginTop: SPACE.md },
  barWrap: { position: 'absolute', left: SPACE.md, right: SPACE.md, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
    paddingLeft: SPACE.sm,
    paddingRight: SPACE.xs,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: ROUND.card,
    maxWidth: '100%',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  count: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: ROUND.pill },
  countLabel: { fontVariant: ['tabular-nums'] },
  barActions: { alignItems: 'center', gap: 2 },
  barAction: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'center', minHeight: 40, paddingHorizontal: 10, borderRadius: ROUND.control },
  barActionLabel: { fontWeight: '500' },
  clear: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
});
