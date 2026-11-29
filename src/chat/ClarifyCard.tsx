/**
 * The clarify card: the agent's question, drawn in place of its tool row as
 * the question variant of beUI's Approval Card. Questions page one at a time
 * with the card's dots and Next control, and the last page's submit sends the
 * locks in order. Answered, it reads as the settled Q&A; waiting, it is the
 * question with its choices disabled. A card whose request never reaches the
 * phone says so.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApprovalCard, type ApprovalCardAnswers, type ApprovalCardQuestion } from '../components/approval-card/index.ts';
import { mixPct } from '../ui/color.ts';
import { useTokens, type Tokens } from '../ui/tokens.ts';
import { useRequests } from './RequestsContext.tsx';
import { RequestButton, TablerIcon, type TablerName } from './requestUi.tsx';
import {
  CLARIFY_COPY,
  RECOMMENDED_LABEL,
  bareChoice,
  readClarifyArgs,
  readClarifyResult,
  stageLocked,
  stagedAnswer,
  type ClarifyQuestion,
  type ClarifyRequest,
  type Stage,
} from './requests.ts';
import type { ToolPart } from './transcript.ts';
import { GlyphSpinner } from '../ui/loaders/GlyphSpinner.tsx';

/** how long a painted card may wait for its request before asking the backend to re-deliver it */
const DELIVERY_GRACE_MS = 4_000;

/**
 * `fallback` is the plain tool row: a clarify the turn stopped on unanswered
 * leaves no dead interactive panel behind.
 */
export function ClarifyCard({ tool, fallback }: { tool: ToolPart; fallback: ReactNode }) {
  const { requests } = useRequests();
  const result = tool.result !== undefined ? tool.result : requests.answered[tool.id];
  if (result !== undefined) return <ClarifySettled result={result} fallback={fallback} />;

  const live = requests.clarify?.toolId === tool.id ? requests.clarify : null;
  if (live) return <ClarifyForm key={live.requestId} request={live} toolArgs={tool.args} />;
  if (tool.status === 'running') return <ClarifyWaiting toolArgs={tool.args} />;
  return <>{fallback}</>;
}

/** the question is on screen but its request has not arrived: shown disabled, and after a grace asks to be re-delivered */
function ClarifyWaiting({ toolArgs }: { toolArgs: unknown }) {
  const { actions } = useRequests();
  const [undelivered, setUndelivered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void actions.redeliver().then((parked) => {
        if (!cancelled && !parked) setUndelivered(true);
      });
    }, DELIVERY_GRACE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [actions]);

  return <ClarifyForm request={null} toolArgs={toolArgs} undelivered={undelivered} />;
}

function Shell({ children, style }: { children: ReactNode; style?: object }) {
  const t = useTokens();
  return <View style={[styles.shell, { backgroundColor: t.uiWidgetSurfaceBackground, borderRadius: t.radius['3xl'] }, style]}>{children}</View>;
}

/** a line led by its text with a quiet glyph trailing (desktop `ClarifyLine`) */
function Line({ icon, children }: { icon: TablerName; children: ReactNode }) {
  const t = useTokens();
  return (
    <View style={styles.line}>
      <View style={styles.lineBody}>{children}</View>
      <View style={styles.lineIcon}>
        <TablerIcon name={icon} size={16} color={t.uiTextTertiary} />
      </View>
    </View>
  );
}

const questionText = (t: Tokens) => ({ color: t.uiTextPrimary, fontSize: t.type.text, lineHeight: t.type.lineHeight, fontWeight: '500' as const });

function ClarifySettled({ result, fallback }: { result: unknown; fallback: ReactNode }) {
  const t = useTokens();
  const { outcome, responses } = readClarifyResult(result);
  if (responses.length === 0) return <>{fallback}</>;
  // skip, and a stopped turn, both end the batch as `cancelled`: the reader chose not to answer
  const cancelled = outcome === 'cancelled';

  return (
    <Shell style={styles.settled}>
      {responses.map((row, index) => {
        const answer = Array.isArray(row.answer) ? row.answer.join(', ') : (row.answer ?? '');
        const blank = !answer.trim();
        return (
          <View key={`${index}-${row.question ?? ''}`} style={styles.pair}>
            {row.question ? (
              <Line icon="message-question">
                <Text style={questionText(t)}>{row.question}</Text>
              </Line>
            ) : null}
            <Line icon="circle-letter-a">
              <Text
                style={[
                  { color: blank ? t.uiTextTertiary : t.uiTextSecondary, fontSize: t.type.text, lineHeight: t.type.lineHeight },
                  blank && { fontStyle: 'italic' },
                ]}
              >
                {blank ? (row.unanswered && !cancelled ? CLARIFY_COPY.noAnswer : CLARIFY_COPY.skipped) : answer}
              </Text>
            </Line>
          </View>
        );
      })}
    </Shell>
  );
}

/** the live batch as beUI's Approval Card questions: paging, staged answers, one submit */
function ClarifyForm({ request, toolArgs, undelivered = false }: { request: ClarifyRequest | null; toolArgs: unknown; undelivered?: boolean }) {
  const t = useTokens();
  const { actions } = useRequests();
  const ready = request !== null && request.questions.length > 0;

  // the args are a display fallback only: they carry no qids to answer under
  const preview = useMemo<ClarifyQuestion[]>(
    () => (readClarifyArgs(toolArgs).questions ?? []).map((q, index) => ({ qid: `args-${index}`, question: q.question, choices: q.choices, multiSelect: q.multiSelect })),
    [toolArgs],
  );
  const questions = ready ? request.questions : preview;

  const [staged, setStaged] = useState<Record<string, Stage>>({});
  const [submitting, setSubmitting] = useState(false);
  const seen = useRef<Record<string, string | null>>({});

  // locked answers (a reconnect replay, or text typed in the composer) stage their questions
  const locked = request?.lockedAnswers;
  useEffect(() => {
    if (!locked) return;
    const before = seen.current;
    seen.current = locked;
    setStaged((current) => stageLocked(questions, locked, before, current));
    // keyed by the replay map only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  const cardQuestions = useMemo<ApprovalCardQuestion[]>(
    () =>
      questions.map((question) => ({
        id: question.qid,
        title: question.question,
        options: question.choices?.map((choice) => {
          const label = bareChoice(choice);
          return { value: choice, label, description: label === choice ? undefined : RECOMMENDED_LABEL, disabled: !ready };
        }),
        multiple: question.multiSelect,
        allowCustom: ready,
        customPlaceholder: question.choices ? CLARIFY_COPY.other : CLARIFY_COPY.placeholder,
      })),
    [questions, ready],
  );

  const answers = useMemo<ApprovalCardAnswers>(() => {
    const next: ApprovalCardAnswers = {};
    for (const question of questions) {
      const stage = staged[question.qid];
      next[question.qid] = { selected: stage?.choices ?? [], custom: stage?.draft ?? '' };
    }
    return next;
  }, [questions, staged]);

  const stageAnswers = useCallback(
    (next: ApprovalCardAnswers) => {
      setStaged((current) => {
        const stagedNext: Record<string, Stage> = { ...current };
        for (const question of questions) {
          const answer = next[question.qid];
          stagedNext[question.qid] = { choices: answer?.selected ?? [], draft: answer?.custom ?? '' };
        }
        return stagedNext;
      });
    },
    [questions],
  );

  const submit = useCallback(
    (final: ApprovalCardAnswers) => {
      if (!ready || submitting) return;
      setSubmitting(true);
      const payload = questions.map((question) => {
        const answer = final[question.qid];
        const stage: Stage = { choices: answer?.selected ?? [], draft: answer?.custom ?? '' };
        return { qid: question.qid, answer: stagedAnswer(question, stage) };
      });
      void actions
        .confirmClarify(payload)
        .then((sent) => {
          if (!sent) setSubmitting(false);
        })
        .catch(() => setSubmitting(false));
    },
    [actions, questions, ready, submitting],
  );

  if (questions.length === 0) {
    return (
      <Shell style={styles.loading}>
        <GlyphSpinner size={14} color={t.uiTextTertiary} label={CLARIFY_COPY.loadingQuestion} />
      </Shell>
    );
  }

  return (
    <View style={styles.form}>
      {undelivered ? <UndeliveredNotice /> : null}
      <ApprovalCard
        questions={cardQuestions}
        answers={answers}
        onAnswersChange={ready ? stageAnswers : undefined}
        onSubmit={ready ? submit : undefined}
        status={submitting ? 'submitting' : 'pending'}
        submitLabel={CLARIFY_COPY.confirmAndContinueLabel}
        disableAnimation={!ready}
      />
      {undelivered || !ready ? null : (
        <View style={styles.confirmBar}>
          <RequestButton size="xs" variant="text" label={CLARIFY_COPY.skip} disabled={submitting} onPress={actions.skipClarify} />
        </View>
      )}
    </View>
  );
}

/** heads a card whose request never reached the phone: nothing on it can answer, so say so */
function UndeliveredNotice() {
  const t = useTokens();
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.notice,
        { borderRadius: t.radius.lg, borderColor: mixPct(t.dtPrimarySolid, 0.3, 'transparent'), backgroundColor: mixPct(t.dtPrimarySolid, 0.04, t.uiBgEditor) },
      ]}
    >
      <TablerIcon name="alert-triangle" size={16} color={t.dtPrimarySolid} />
      <Text style={[styles.noticeText, { color: t.uiTextSecondary }]}>{CLARIFY_COPY.notDelivered}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { paddingHorizontal: 14, paddingVertical: 12 },
  settled: { marginVertical: 6, gap: 10 },
  loading: { marginVertical: 6, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  pair: { gap: 4 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lineBody: { flex: 1, minWidth: 0 },
  lineIcon: { marginTop: 1 },
  form: { marginVertical: 6, gap: 10 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 16 },
  confirmBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
});
