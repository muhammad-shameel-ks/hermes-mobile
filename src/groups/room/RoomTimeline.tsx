/**
 * The room's scrollable log: `buildTimeline` rows (each a memoised `RoomMessageRow`), the "show earlier"
 * pill pulling older history in, and the pending-action cards plus the quiet "room is working" row at the
 * tail - exactly where TranscriptPane docks its own ShowEarlier header and PendingApprovals footer.
 *
 * beUI's MessageScroller is the only scroll authority: following the tail, the jump pill and the top fade
 * are its, and pull-to-refresh and the show-earlier header feed into the same scroll view.
 */
import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Bot } from '../../bots/roster.ts';
import { Loader } from '../../components/loader/index.ts';
import { MessageGroup } from '../../components/message/index.ts';
import { MessageScroller } from '../../components/message-scroller/index.ts';
import { usePullRefresh } from '../../ui/usePullRefresh.tsx';
import { ShowEarlier } from '../../chat/ShowEarlier.tsx';
import { useTokens } from '../../ui/tokens.ts';
import { buildTimeline, type GroupMember, type PendingAction, type TimelineRow } from '../rooms.ts';
import type { RoomEvent } from '../../../vendor/hermes-shared/src/gateway-contract.generated.ts';
import { PendingActionCard } from './PendingActionCard.tsx';
import { RoomMessageRow } from './RoomMessage.tsx';

type Entry = { row: TimelineRow; continued: boolean };

/** consecutive messages from the same member drop the repeat label and avatar; any other row breaks the run */
function decorate(rows: readonly TimelineRow[]): Entry[] {
  const out: Entry[] = new Array(rows.length);
  let prevId: string | null = null;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const id = row.kind === 'member' ? (row.member?.memberId ?? row.speaker) : null;
    out[i] = { row, continued: id !== null && id === prevId };
    prevId = id;
  }
  return out;
}

type Props = {
  events: readonly RoomEvent[];
  members: readonly GroupMember[];
  roster: Readonly<Record<string, Bot>>;
  loadImage: (name: string) => Promise<string | null>;
  more: boolean;
  loadingEarlier: boolean;
  onLoadEarlier: () => void;
  refreshing: boolean;
  onRefresh: () => void;
  pending: readonly PendingAction[];
  busy: boolean;
  onApprove: (action: Extract<PendingAction, { kind: 'approval' }>, choice: 'once' | 'deny') => void;
  onRetryTask: (taskId: string) => void;
  working: boolean;
};

function RoomTimelineImpl({ events, members, roster, loadImage, more, loadingEarlier, onLoadEarlier, refreshing, onRefresh, pending, busy, onApprove, onRetryTask, working }: Props) {
  const t = useTokens();
  const pull = usePullRefresh({ refreshing, onRefresh });
  const rows = useMemo(() => buildTimeline(events, members), [events, members]);
  const entries = useMemo(() => decorate(rows), [rows]);

  const header = useMemo(
    () => (
      <>
        {pull.header}
        {more ? <ShowEarlier loading={loadingEarlier} onPress={onLoadEarlier} /> : null}
      </>
    ),
    [more, loadingEarlier, onLoadEarlier, pull.header],
  );

  // the last row is the most recent event; it reads as a reply to the newest user turn only when it is one
  const showWorking = working && rows[rows.length - 1]?.kind !== 'member';
  const footer = useMemo(() => {
    if (pending.length === 0 && !showWorking) return null;
    return (
      <View style={styles.footer}>
        {pending.map((action) => (
          <PendingActionCard key={action.key} action={action} members={members} busy={busy} onApprove={onApprove} onRetryTask={onRetryTask} />
        ))}
        {showWorking ? (
          <View style={styles.working}>
            <Loader size={12} color={t.uiTextTertiary} label="The room is working" />
            <Text style={[styles.workingText, { color: t.uiTextTertiary }]}>{'The room is working…'}</Text>
          </View>
        ) : null}
      </View>
    );
  }, [pending, members, busy, onApprove, onRetryTask, showWorking, t]);

  return (
    <MessageScroller
      label="Room conversation"
      busy={working}
      messageCount={entries.length}
      followOutput
      followThreshold={56}
      fadeTop
      fadeColor={t.uiChatSurfaceBackground}
      contentContainerStyle={styles.content}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      refreshControl={pull.refreshControl}
      onScroll={pull.track}
      scrollEventThrottle={16}
    >
      {header}
      <MessageGroup spacing="compact">
        {entries.map((entry) => (
          <RoomMessageRow key={entry.row.key} row={entry.row} continued={entry.continued} members={members} roster={roster} loadImage={loadImage} />
        ))}
      </MessageGroup>
      {footer}
    </MessageScroller>
  );
}

export const RoomTimeline = memo(RoomTimelineImpl);

const styles = StyleSheet.create({
  content: { paddingTop: 10, paddingBottom: 10 },
  footer: { paddingHorizontal: 20 },
  working: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  workingText: { fontSize: 12.5 },
});
