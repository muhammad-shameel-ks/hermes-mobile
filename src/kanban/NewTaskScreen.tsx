/**
 * The new-task form (desktop `board.tsx` `NewTaskDialog`) as a pushed screen: title, description, priority,
 * workspace (the board's default kind, with an optional path override), assignee (the orchestration default,
 * any profile, or parked), skills, a parent and goal mode, with the auxiliary model's rough estimate on
 * request. A title-only create runs: "default" resolves to the dispatcher's default assignee, never silently
 * unassigned. The task lands in the lane it was asked for (create derives triage or ready; a different lane
 * is a follow-up move).
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OverlayScreen } from '../app/overlay.tsx';
import { Alert as BeuiAlert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '../components/alert/index.ts';
import { Card } from '../components/card/index.ts';
import { Input } from '../components/input/index.ts';
import { Switch } from '../components/switch/index.ts';
import { gateway } from '../files/gateway.ts';
import { errorMessage } from '../files/rest.ts';
import { ActionButton, SegmentedControl } from '../settings/primitives.tsx';
import { Codicon } from '../ui/Codicon.tsx';
import { outcome, tick } from '../ui/haptics.ts';
import { KeyboardPaddedView } from '../ui/KeyboardPaddedView.tsx';
import { PAGE_INSET, ROUND, SPACE, TOUCH, TYPE } from '../ui/native.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { MONO, useTokens } from '../ui/tokens.ts';
import { compactNumber, splitSkills } from './model.ts';
import { createKanbanRest } from './rest.ts';
import { COMPLEXITY_TEXT, K, laneLabel } from './text.ts';
import type { BoardsResponse, KanbanProfile, TaskEstimate } from './types.ts';
import { Avatar, ProfileSheet, type ProfileChoice } from './ui.tsx';
import { bumpKanbanVersion } from './version.ts';

const WORKSPACE_KINDS = ['scratch', 'worktree', 'dir'] as const;
type WorkspaceKind = (typeof WORKSPACE_KINDS)[number];

/** the assignee field: the resolved default, a named profile, or parked (won't run) */
type AssigneeChoice = { kind: 'default' } | { kind: 'profile'; name: string } | { kind: 'parked' };

export type NewTaskScreenProps = {
  board: string;
  lane: string;
  parents: ReadonlyArray<{ id: string; title: string }>;
  onClose: () => void;
};

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const t = useTokens();
  return (
    <View style={styles.field}>
      <Text style={[TYPE.micro, styles.fieldLabel, { color: t.uiTextQuaternary }]}>{label}</Text>
      {children}
      {hint ? <Text style={[TYPE.micro, { color: t.uiTextQuaternary }]}>{hint}</Text> : null}
    </View>
  );
}

export default function NewTaskScreen({ board, lane, parents, onClose }: NewTaskScreenProps) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { api, profile } = gateway();
  const rest = useMemo(() => createKanbanRest(api, { profile, board: () => board }), [api, profile, board]);
  useEffect(() => () => rest.dispose(), [rest]);

  const [profiles, setProfiles] = useState<KanbanProfile[]>([]);
  const [boards, setBoards] = useState<BoardsResponse | null>(null);
  const [resolvedDefault, setResolvedDefault] = useState('default');
  useEffect(() => {
    let alive = true;
    void rest.profiles().then((r) => alive && setProfiles(r.profiles), () => undefined);
    void rest.boards().then((r) => alive && setBoards(r), () => undefined);
    void rest.orchestration().then((r) => alive && setResolvedDefault(r.resolved_default_assignee || 'default'), () => undefined);
    return () => {
      alive = false;
    };
  }, [rest]);

  // a task inherits the board's project directory and the kind it implies unless overridden here
  const currentBoard = boards?.boards.find((b) => b.slug === (board || boards.current));
  const boardKind = (WORKSPACE_KINDS as readonly string[]).includes(currentBoard?.default_workspace_kind ?? '') ? (currentBoard?.default_workspace_kind as WorkspaceKind) : 'scratch';
  const boardDir = currentBoard?.default_workdir || '';

  const isTriage = lane === 'triage';
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState('0');
  const [kind, setKind] = useState<WorkspaceKind | null>(null);
  const [path, setPath] = useState('');
  const [assignee, setAssignee] = useState<AssigneeChoice>({ kind: 'default' });
  const [skills, setSkills] = useState('');
  const [parent, setParent] = useState('');
  const [goalMode, setGoalMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<TaskEstimate | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [sheet, setSheet] = useState<'assignee' | 'parent' | null>(null);
  const workspaceKind = kind ?? boardKind;

  const assigneeLabel = assignee.kind === 'default' ? K.defaultOption(resolvedDefault) : assignee.kind === 'parked' ? K.parkedOption : assignee.name;
  const assigneeFace = assignee.kind === 'default' ? resolvedDefault : assignee.kind === 'profile' ? assignee.name : null;
  const parentTitle = parent ? (parents.find((p) => p.id === parent)?.title ?? parent) : K.noParent;

  const runEstimate = async () => {
    if (!title.trim() || estimating) return;
    setEstimating(true);
    try {
      const result = await rest.estimateNew(title.trim(), body.trim());
      if (result.ok) setEstimate(result);
      else setError(result.reason || K.couldNotEstimate);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setEstimating(false);
    }
  };

  const submit = async () => {
    const trimmed = title.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const skillList = splitSkills(skills);
      const { task, warning } = await rest.createTask({
        title: trimmed,
        body: body.trim() || undefined,
        assignee: assignee.kind === 'parked' ? undefined : assignee.kind === 'profile' ? assignee.name : resolvedDefault,
        priority: Number(priority) || 0,
        skills: skillList.length ? skillList : undefined,
        parents: parent ? [parent] : undefined,
        triage: isTriage,
        goal_mode: goalMode,
        workspace_kind: workspaceKind,
        // empty: the backend inherits the board's project directory
        workspace_path: workspaceKind !== 'scratch' && path.trim() ? path.trim() : undefined,
      });
      if (task && task.status !== lane) await rest.patchTask(task.id, { status: lane });
      outcome('submit');
      bumpKanbanVersion();
      onClose();
      // the dispatcher-presence warning ("this ready task will sit idle"): not an error, but worth knowing
      if (warning) Alert.alert(K.createTask, warning);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const picker = (label: string, lead: ReactNode, onPress: () => void) => (
    <Card
      variant="muted"
      size="compact"
      className="gap-0 py-0"
      onPress={onPress}
      accessibilityRole="button"
      style={styles.pickerCard}
    >
      <View style={styles.pickerRow}>
        {lead}
        <Text numberOfLines={1} style={[TYPE.row, styles.pickerLabel, { color: t.uiTextPrimary }]}>
          {label}
        </Text>
        <Codicon name="chevron-down" size={12} color={t.uiTextTertiary} />
      </View>
    </Card>
  );

  const assigneeLeading: ProfileChoice[] = [{ key: 'default', label: K.defaultOption(resolvedDefault), profile: resolvedDefault }];
  const assigneeTrailing: ProfileChoice[] = [{ key: 'parked', label: K.parkedOption, profile: null }];

  return (
    <OverlayScreen title={K.newTaskIn(laneLabel(lane))} onBack={onClose} largeTitle>
      <KeyboardPaddedView style={styles.flex}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Input
            autoFocus
            value={title}
            onChangeText={setTitle}
            placeholder={isTriage ? K.titlePlaceholderTriage : K.titlePlaceholder}
            returnKeyType="next"
            accessibilityLabel={K.titlePlaceholder}
          />
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={K.descPlaceholder}
            placeholderTextColor={t.uiTextQuaternary}
            multiline
            textAlignVertical="top"
            accessibilityLabel={K.descPlaceholder}
            style={[styles.body, { color: t.uiTextPrimary, backgroundColor: t.uiBgEditor, borderColor: t.uiStrokeSecondary }]}
          />

          <Field label={K.assignee}>{picker(assigneeLabel, assigneeFace ? <Avatar name={assigneeFace} size={20} /> : <Codicon name="circle-slash" size={14} color={t.uiTextTertiary} />, () => setSheet('assignee'))}</Field>

          <Field label={K.priority}>
            <Input value={priority} onChangeText={setPriority} keyboardType="number-pad" accessibilityLabel={K.priority} />
          </Field>

          <Field label={K.workspace} hint={workspaceKind === boardKind ? `${workspaceKind}${K.boardDefaultSuffix}` : undefined}>
            <SegmentedControl options={WORKSPACE_KINDS.map((id) => ({ id, label: id }))} value={workspaceKind} onChange={setKind} />
          </Field>
          {workspaceKind !== 'scratch' ? (
            <Field label={K.workspaceOverride} hint={boardDir ? K.workspaceInheritDir(boardDir) : K.workspaceInheritGeneric}>
              <Input
                value={path}
                onChangeText={setPath}
                placeholder={boardDir || K.workspaceInherit}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={K.workspaceOverride}
                style={styles.mono}
              />
            </Field>
          ) : null}

          <Field label={K.skills}>
            <Input
              value={skills}
              onChangeText={setSkills}
              placeholder={K.skillsPlaceholder}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={K.skills}
            />
          </Field>

          {parents.length > 0 ? <Field label={K.parent}>{picker(parentTitle, null, () => setSheet('parent'))}</Field> : null}

          <View style={styles.toggle}>
            <View style={styles.flex}>
              <Text style={[TYPE.row, { color: t.uiTextPrimary }]}>{K.goalMode}</Text>
              <Text style={[TYPE.micro, { color: t.uiTextQuaternary, marginTop: 2 }]}>{K.goalModeHint}</Text>
            </View>
            <Switch
              checked={goalMode}
              accessibilityLabel={K.goalMode}
              onCheckedChange={(on) => {
                tick();
                setGoalMode(on);
              }}
            />
          </View>

          <View style={styles.estimate}>
            {estimate?.ok ? (
              <View style={styles.flex}>
                <Text style={[TYPE.caption, { color: t.uiTextSecondary, fontVariant: ['tabular-nums'] }]}>
                  ~{compactNumber(estimate.est_tokens)} {K.tokUnit}
                  {estimate.complexity ? ` · ${COMPLEXITY_TEXT[estimate.complexity] ?? estimate.complexity}` : ''}
                </Text>
                {estimate.rationale ? <Text style={[TYPE.micro, { color: t.uiTextQuaternary, marginTop: 2 }]}>{estimate.rationale}</Text> : null}
              </View>
            ) : (
              <Text style={[styles.flex, TYPE.micro, { color: t.uiTextQuaternary }]}>{K.makesModelCall}</Text>
            )}
            <ActionButton
              label={estimating ? K.estimating : estimate?.ok ? K.reEstimate : K.estimate}
              icon="dashboard"
              variant="ghost"
              busy={estimating}
              disabled={!title.trim()}
              onPress={() => void runEstimate()}
            />
          </View>

          {error ? (
            <BeuiAlert variant="destructive" accessibilityRole="alert">
              <AlertIcon />
              <AlertContent>
                <AlertTitle>{K.createTask}</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </AlertContent>
            </BeuiAlert>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { borderTopColor: t.uiStrokeQuaternary, paddingBottom: Math.max(insets.bottom, 10) }]}>
          <ActionButton label={K.cancel} variant="ghost" onPress={onClose} />
          <ActionButton label={busy ? K.creating : K.createTask} busy={busy} disabled={!title.trim()} onPress={() => void submit()} />
        </View>
      </KeyboardPaddedView>

      <ProfileSheet
        visible={sheet === 'assignee'}
        title={K.assignee}
        profiles={profiles.filter((p) => p.name !== resolvedDefault)}
        current={assignee.kind === 'profile' ? assignee.name : null}
        leading={assigneeLeading}
        trailing={assigneeTrailing}
        onPick={(choice) => setAssignee(choice.key === 'default' ? { kind: 'default' } : choice.key === 'parked' ? { kind: 'parked' } : { kind: 'profile', name: choice.label })}
        onClose={() => setSheet(null)}
      />
      <Sheet visible={sheet === 'parent'} onClose={() => setSheet(null)}>
        <Text style={[TYPE.section, styles.sheetTitle, { color: t.uiTextPrimary }]}>{K.parent}</Text>
        <ScrollView style={styles.sheetList}>
          {[{ id: '', title: K.noParent }, ...parents].map((option) => (
            <Pressable
              key={option.id || 'none'}
              onPress={() => {
                tick();
                setParent(option.id);
                setSheet(null);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.sheetRow, pressed && { backgroundColor: t.uiRowActiveBackground }]}
            >
              <Text numberOfLines={2} style={[TYPE.row, { flex: 1, color: t.uiTextPrimary }]}>
                {option.title || option.id}
              </Text>
              {option.id === parent ? <Codicon name="check" size={14} color={t.uiTextSecondary} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </OverlayScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: PAGE_INSET, gap: SPACE.lg, paddingBottom: SPACE.xxxl },
  body: {
    minHeight: 96,
    ...TYPE.body,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: ROUND.control,
  },
  mono: { fontFamily: MONO, fontSize: 13 },
  field: { gap: SPACE.sm },
  fieldLabel: { letterSpacing: 1.1, textTransform: 'uppercase' },
  pickerCard: { minHeight: TOUCH },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH, paddingHorizontal: SPACE.md },
  pickerLabel: { flex: 1, minWidth: 0 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACE.sm, paddingHorizontal: PAGE_INSET, paddingTop: SPACE.sm, borderTopWidth: StyleSheet.hairlineWidth },
  sheetTitle: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.xs, paddingBottom: SPACE.sm },
  sheetList: { maxHeight: 460 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH, paddingHorizontal: PAGE_INSET, paddingVertical: SPACE.sm },
});
