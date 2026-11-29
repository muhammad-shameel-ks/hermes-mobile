/**
 * The two pending-action cards above the composer: a command waiting on the reader's approval, and a
 * turn the driver left indeterminate after a disconnect. Built from beUI's Card and Button surfaces with
 * the native type scale; copy follows the desktop's `group.*` i18n strings.
 */
import { memo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button, StatefulButton } from '../../components/button/index.ts';
import { Card, CardContent, CardFooter, CardHeader } from '../../components/card/index.ts';
import { Codicon } from '../../ui/Codicon.tsx';
import { TYPE } from '../../ui/native.ts';
import { MONO, useTokens, type Tokens } from '../../ui/tokens.ts';
import type { GroupMember, PendingAction } from '../rooms.ts';

type ApprovalAction = Extract<PendingAction, { kind: 'approval' }>;
type RetryAction = Extract<PendingAction, { kind: 'retry' }>;

type Props = {
  action: PendingAction;
  members: readonly GroupMember[];
  busy: boolean;
  onApprove: (action: ApprovalAction, choice: 'once' | 'deny') => void;
  onRetryTask: (taskId: string) => void;
};

function PendingActionCardImpl({ action, members, busy, onApprove, onRetryTask }: Props) {
  const t = useTokens();
  if (action.kind === 'retry') return <RetryCard t={t} action={action} busy={busy} onRetryTask={onRetryTask} />;
  const member = members.find((candidate) => candidate.memberId === action.memberId) ?? null;
  return <ApprovalCard t={t} action={action} member={member} busy={busy} onApprove={onApprove} />;
}

function ApprovalCard({ t, action, member, busy, onApprove }: { t: Tokens; action: ApprovalAction; member: GroupMember | null; busy: boolean; onApprove: Props['onApprove'] }) {
  const [choosing, setChoosing] = useState<'once' | 'deny' | null>(null);
  const handle = member?.handle ?? action.memberId;

  const choose = (choice: 'once' | 'deny') => {
    setChoosing(choice);
    onApprove(action, choice);
  };

  return (
    <Card variant="outlined" size="compact" style={styles.card}>
      <CardHeader>
        <View style={styles.header}>
          <Codicon name="terminal" size={14} color={t.uiTextSecondary} />
          {/* desktop i18n.ts group.wantsToRunCommand */}
          <Text style={[TYPE.caption, { color: t.uiTextSecondary, flexShrink: 1 }]}>{`@${handle} wants to run a command:`}</Text>
        </View>
      </CardHeader>
      <CardContent className="gap-1.5">
        {action.command ? (
          <Text numberOfLines={6} selectable style={[styles.command, { color: t.uiTextPrimary }]}>
            {action.command}
          </Text>
        ) : null}
        {action.description ? <Text style={[TYPE.caption, { color: t.uiTextTertiary }]}>{action.description}</Text> : null}
      </CardContent>
      <CardFooter className="justify-end">
        <StatefulButton
          variant="ghost"
          size="sm"
          disabled={busy}
          state={busy && choosing === 'deny' ? 'loading' : 'idle'}
          loadingText="Denying"
          onPress={() => choose('deny')}
        >
          Deny
        </StatefulButton>
        <StatefulButton
          variant="primary"
          size="sm"
          disabled={busy}
          state={busy && choosing === 'once' ? 'loading' : 'idle'}
          loadingText="Allowing"
          onPress={() => choose('once')}
        >
          Allow once
        </StatefulButton>
      </CardFooter>
    </Card>
  );
}

function RetryCard({ t, action, busy, onRetryTask }: { t: Tokens; action: RetryAction; busy: boolean; onRetryTask: (taskId: string) => void }) {
  const confirm = () => {
    Alert.alert('Retry this turn?', 'Side effects may already have occurred; retrying does not undo them.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Retry', onPress: () => onRetryTask(action.taskId) },
    ]);
  };
  return (
    <Card variant="outlined" size="compact" style={styles.card}>
      <CardContent>
        <Text style={[TYPE.caption, { color: t.uiTextSecondary }]}>{"A bot's turn did not finish. Side effects may already have happened."}</Text>
      </CardContent>
      <CardFooter className="justify-end">
        <Button variant="primary" size="sm" disabled={busy} onPress={confirm}>
          Retry
        </Button>
      </CardFooter>
    </Card>
  );
}

export const PendingActionCard = memo(PendingActionCardImpl);

const styles = StyleSheet.create({
  card: { marginTop: 8, gap: 8, paddingTop: 10, paddingBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  command: { fontFamily: MONO, fontSize: 12, lineHeight: 18 },
});
