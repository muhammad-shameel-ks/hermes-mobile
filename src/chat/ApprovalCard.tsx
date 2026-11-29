/**
 * Approval cards: the queue of commands the gateway waits on, drawn with beUI's
 * Tool Approval card at the foot of the transcript. One card shows at a time
 * and the next in the queue promotes when it is answered. Allow once answers
 * `once`, Deny answers `deny`; the more-options menu offers a session-wide
 * allow and, behind a second confirm, a permanent one. Swiping the card left
 * denies; no gesture ever grants.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AgentActivity, type AgentActivityItem } from '../components/agent-activity/index.ts';
import { ToolApproval, ToolApprovalCode, type ToolApprovalParameter, type ToolApprovalStatus } from '../components/tool-approval/index.ts';
import { useReducedMotionPreference } from '../hooks/use-reduced-motion.ts';
import { SPRING_SWAP } from '../styles/motion.ts';
import { ActionSheet, Sheet } from '../ui/Sheet.tsx';
import { SCAFFOLD_OPACITY, useTokens } from '../ui/tokens.ts';
import { useRequests } from './RequestsContext.tsx';
import { RequestButton } from './requestUi.tsx';
import { APPROVAL_COPY, approvalDetails, approvalOptions, type ApprovalChoice, type ApprovalRequest } from './requests.ts';
import { buildToolView, isFileEditTool, summarizeToolRun } from './toolView.ts';
import type { ToolPart } from './transcript.ts';

/** the chat rows' side inset (ChatScreen `SIDE_INSET`) */
const SIDE_INSET = 24;
/** how far a card must travel left before letting go denies it */
const SWIPE = 56;

/** The transcript's approval host: the run summary and the queue's front card, mounted for the whole chat so a card can leave. */
export function PendingApprovals() {
  const { requests, activity } = useRequests();
  const { approvals, approvalTotal } = requests;
  const reduced = useReducedMotionPreference();
  const padding = useSharedValue(0);
  const open = approvals.length > 0;

  useEffect(() => {
    // the block padding arrives at once and eases out over 220 ms
    padding.value = open ? 8 : withTiming(0, { duration: reduced ? 0 : 220, easing: Easing.inOut(Easing.ease) });
  }, [open, reduced, padding]);

  const animated = useAnimatedStyle(() => ({ paddingVertical: padding.value }));

  return (
    <View style={styles.footer}>
      <Animated.View style={[styles.stack, animated]}>
        {open ? <ApprovalActivity activity={activity} reduced={reduced} /> : null}
        <ApprovalQueue approvals={approvals} total={approvalTotal} />
      </Animated.View>
    </View>
  );
}

/** the turn's terminal and code calls summarised above the card, or the plain label when there are none */
function ApprovalActivity({ activity, reduced }: { activity: ToolPart[]; reduced: boolean }) {
  const t = useTokens();
  const summary = activity.length ? summarizeToolRun(activity, activity.some((tool) => tool.status === 'running')) : '';
  const items = activity.map((tool): AgentActivityItem => {
    const view = buildToolView(tool);
    return {
      id: tool.id,
      type: 'tool',
      action: tool.name === 'terminal' ? 'run' : isFileEditTool(tool.name) ? 'edit' : 'read',
      target: view.title,
      ...(view.diffStats ? { additions: view.diffStats.added, deletions: view.diffStats.removed } : {}),
    };
  });
  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(220)}
      exiting={reduced ? undefined : FadeOut.duration(220)}
      style={[styles.activity, { opacity: SCAFFOLD_OPACITY, minHeight: t.type.lineHeight }]}
    >
      <AgentActivity
        items={items}
        status="complete"
        summary={summary || APPROVAL_COPY.jumpToApproval}
        defaultOpen={false}
        disableAnimation={reduced}
        maxHeight={160}
      />
    </Animated.View>
  );
}

function ApprovalQueue({ approvals, total }: { approvals: ApprovalRequest[]; total: number }) {
  const front = approvals[0];
  if (!front) return null;
  // the counter reads from the queue as the server counted it, so it survives promotions
  const position = total - approvals.length + 1;
  return (
    <View style={styles.queue}>
      <FrontApproval key={front.requestId ?? 'legacy'} request={front} position={position} total={total} />
    </View>
  );
}

/** the front card: beUI's hold-to-approve tool approval, plus swipe-left deny and the allow menu */
function FrontApproval({ request, position, total }: { request: ApprovalRequest; position: number; total: number }) {
  const t = useTokens();
  const { actions } = useRequests();
  const reduced = useReducedMotionPreference();
  const [submitting, setSubmitting] = useState<ApprovalChoice | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirmAlways, setConfirmAlways] = useState(false);
  const locked = useRef(false);
  const x = useSharedValue(0);
  const { session, always } = approvalOptions(request);
  const { showsDescription, text } = approvalDetails(request);
  const status: ToolApprovalStatus = submitting === null ? 'pending' : submitting === 'deny' ? 'denied' : 'approving';
  const label = showsDescription ? APPROVAL_COPY.commandDetails : APPROVAL_COPY.command;
  const parameters: ToolApprovalParameter[] =
    !showsDescription && text
      ? [
          {
            id: 'command',
            label: APPROVAL_COPY.command,
            value: (
              <ScrollView style={styles.command} nestedScrollEnabled>
                <ToolApprovalCode code={text} />
              </ScrollView>
            ),
          },
        ]
      : [];

  /** shared press feedback; a failed answer unlocks the card and puts it back where it was */
  const settle = useCallback(
    (sent: boolean) => {
      if (sent) return;
      locked.current = false;
      setSubmitting(null);
      x.value = reduced ? 0 : withSpring(0, SPRING_SWAP);
    },
    [reduced, x],
  );

  const respond = useCallback(
    (choice: ApprovalChoice) => {
      if (locked.current) return;
      locked.current = true;
      setSubmitting(choice);
      void actions.answerApproval(request.requestId, choice).then(settle).catch(() => settle(false));
    },
    [actions, request.requestId, settle],
  );

  const deny = useCallback(() => respond('deny'), [respond]);

  // only left is a swipe, so a right drag stays the drawer's and no swipe ever allows
  const pan = Gesture.Pan()
    .enabled(submitting === null && !menu && !confirmAlways)
    .activeOffsetX(-16)
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      x.value = event.translationX < 0 ? event.translationX : 0;
    })
    .onEnd((event) => {
      const fast = event.velocityX < -600 && event.translationX < -18;
      if (event.translationX < -SWIPE || fast) scheduleOnRN(deny);
      else x.value = reduced ? 0 : withSpring(0, SPRING_SWAP);
    })
    .onFinalize((_event, success) => {
      if (!success) x.value = reduced ? 0 : withSpring(0, SPRING_SWAP);
    });

  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const menuActions = [
    ...(session ? [{ label: APPROVAL_COPY.allowSession, onPress: () => respond('session') }] : []),
    // let the menu leave before the confirm opens, so the two sheets never fight over the screen
    ...(always ? [{ label: APPROVAL_COPY.alwaysAllowMenu, onPress: () => void setTimeout(() => setConfirmAlways(true), 50) }] : []),
    { label: APPROVAL_COPY.reject, destructive: true, onPress: () => respond('deny') },
  ];

  return (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View style={animated}>
          <ToolApproval
            tool={total > 1 ? `${label} · ${position} / ${total}` : label}
            title={showsDescription ? label : request.description.trim() || label}
            description={showsDescription ? text : undefined}
            parameters={parameters}
            defaultOpen
            status={status}
            disableAnimation={reduced}
            onApprove={() => respond('once')}
            onDeny={() => respond('deny')}
            // the menu carries both allow scopes; the hold confirms it was deliberate
            onAlwaysAllow={session || always ? () => setMenu(true) : undefined}
          />
        </Animated.View>
      </GestureDetector>

      <ActionSheet visible={menu} actions={menuActions} onClose={() => setMenu(false)} />
      <Sheet visible={confirmAlways} onClose={() => setConfirmAlways(false)}>
        <View style={styles.confirm}>
          <Text style={[styles.confirmTitle, { color: t.uiTextPrimary }]}>{APPROVAL_COPY.alwaysTitle}</Text>
          <Text style={[styles.confirmBody, { color: t.uiTextSecondary }]}>{APPROVAL_COPY.alwaysDescription(request.description)}</Text>
          {request.command.trim() ? (
            <ScrollView style={styles.confirmCommand} nestedScrollEnabled>
              <ToolApprovalCode code={request.command.trim()} />
            </ScrollView>
          ) : null}
          <View style={styles.confirmActions}>
            <RequestButton label={APPROVAL_COPY.cancel} variant="ghost" onPress={() => setConfirmAlways(false)} />
            <RequestButton
              label={APPROVAL_COPY.alwaysAllow}
              variant="destructive"
              onPress={() => {
                setConfirmAlways(false);
                respond('always');
              }}
            />
          </View>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: SIDE_INSET },
  stack: { width: '100%', maxWidth: 576 },
  activity: { marginBottom: 4, justifyContent: 'center' },
  queue: { paddingTop: 8 },
  command: { maxHeight: 160 },
  confirm: { paddingHorizontal: 20, paddingBottom: 4, gap: 10 },
  confirmTitle: { fontSize: 17, fontWeight: '600' },
  confirmBody: { fontSize: 13, lineHeight: 19 },
  confirmCommand: { maxHeight: 160 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
