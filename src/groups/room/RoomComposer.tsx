/**
 * The room's composer: beUI's PromptInput for the field and send control, the '@' mention trigger and its
 * suggestion panel, and the unsent-send banner. The draft lives in this component's own state - never
 * lifted to GroupRoomScreen - so typing never re-renders the timeline above it.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { TextInputInstance } from '@rn-instances';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Bot } from '../../bots/roster.ts';
import { Button } from '../../components/button/index.ts';
import { Card } from '../../components/card/index.ts';
import { Loader } from '../../components/loader/index.ts';
import { PromptInput } from '../../components/prompt-input/index.ts';
import { useKeyboardOpen } from '../../chat/useKeyboardOpen.ts';
import { Codicon } from '../../ui/Codicon.tsx';
import { ROUND, SPACE, TOUCH, TYPE } from '../../ui/native.ts';
import { useTokens } from '../../ui/tokens.ts';
import { completeMention, mentionAtEnd, mentionOptions, type GroupMember, type MentionOption } from '../rooms.ts';
import type { SendOutcome, Unsent } from '../roomStore.ts';
import { MemberAvatar } from './MemberAvatar.tsx';

const EMPTY_OPTIONS: readonly MentionOption[] = [];
const PANEL_MAX_HEIGHT = 240;

type Props = {
  members: readonly GroupMember[];
  roster: Readonly<Record<string, Bot>>;
  loadImage: (name: string) => Promise<string | null>;
  ready: boolean;
  driverMissing: boolean;
  sending: boolean;
  unsent: Unsent | null;
  onSend: (text: string) => Promise<SendOutcome>;
  onRetryUnsent: () => void;
};

function RoomComposerImpl({ members, roster, loadImage, ready, driverMissing, sending, unsent, onSend, onRetryUnsent }: Props) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardOpen();
  const [draft, setDraft] = useState('');
  const inputRef = useRef<TextInputInstance>(null);
  // leaving the room unmounts a focused input; Android would keep the keyboard up over the screen behind
  useEffect(() => () => Keyboard.dismiss(), []);

  const mention = mentionAtEnd(draft);
  const query = mention?.query ?? null;
  const options = useMemo(() => (query === null ? EMPTY_OPTIONS : mentionOptions(members, query)), [query, members]);

  const pick = useCallback((handle: string) => {
    setDraft((prev) => completeMention(prev, handle));
    inputRef.current?.focus();
  }, []);

  const appendMention = useCallback(() => {
    setDraft((prev) => (prev === '' || /\s$/.test(prev) ? `${prev}@` : `${prev} @`));
    inputRef.current?.focus();
  }, []);

  const hasUnsent = unsent !== null;
  const canSend = !hasUnsent && !sending && ready && !driverMissing && draft.trim() !== '';

  const submit = useCallback(() => {
    if (!canSend) return;
    const text = draft;
    void onSend(text).then((outcome) => {
      if (outcome === 'sent' || outcome === 'unconfirmed') setDraft('');
    });
  }, [canSend, draft, onSend]);

  return (
    <View style={[styles.dock, { paddingBottom: keyboardVisible ? SPACE.sm : Math.max(insets.bottom, SPACE.sm) }]}>
      {query !== null ? <MentionPanel options={options} members={members} roster={roster} loadImage={loadImage} onPick={pick} /> : null}

      {unsent ? (
        <Card
          variant="outlined"
          size="compact"
          className="gap-0 py-0"
          style={[styles.unsent, { backgroundColor: t.uiBgSecondary, borderColor: t.uiStrokeSecondary, borderRadius: ROUND.card }]}
        >
          <View style={styles.unsentBody}>
            <Text style={[TYPE.caption, { color: t.uiTextSecondary }]}>Your last message is not confirmed. Retrying sends it exactly once.</Text>
            <Text numberOfLines={3} style={[TYPE.micro, { color: t.uiTextTertiary, fontStyle: 'italic' }]}>
              {unsent.text}
            </Text>
          </View>
          <Button variant="secondary" size="sm" onPress={onRetryUnsent} style={styles.unsentRetry}>
            Retry
          </Button>
        </Card>
      ) : null}

      <PromptInput
        ref={inputRef}
        value={draft}
        onValueChange={setDraft}
        onSubmit={submit}
        maxRows={6}
        placeholder="Say something. Every bot in this group hears the room."
        accessibilityLabel="Message"
        accessibilityHint="Say something. Every bot in this group hears the room."
        selectionColor={t.uiAccent}
        disabled={hasUnsent || !ready || driverMissing}
      />

      <View style={styles.utilityRow}>
        <Button
          variant="ghost"
          size="lg"
          onPress={appendMention}
          disabled={hasUnsent}
          accessibilityLabel="Mention a bot"
          hitSlop={4}
          style={[styles.mentionButton, { borderRadius: ROUND.pill }]}
        >
          @
        </Button>
        <View style={styles.spacer} />
        {sending ? <Loader variant="spinner" size={14} color={t.uiTextTertiary} label="Sending" /> : null}
      </View>
    </View>
  );
}

function MentionPanel({
  options,
  members,
  roster,
  loadImage,
  onPick,
}: {
  options: readonly MentionOption[];
  members: readonly GroupMember[];
  roster: Readonly<Record<string, Bot>>;
  loadImage: (name: string) => Promise<string | null>;
  onPick: (handle: string) => void;
}) {
  const t = useTokens();
  return (
    <Card
      variant="outlined"
      size="compact"
      className="gap-0 py-0"
      style={[styles.panel, { backgroundColor: t.uiBgElevated, borderColor: t.uiStrokeSecondary, borderRadius: ROUND.card }]}
    >
      {options.length === 0 ? (
        <Text style={[TYPE.caption, styles.panelEmpty, { color: t.uiTextTertiary }]}>No matching bots</Text>
      ) : (
        <ScrollView keyboardShouldPersistTaps="always" style={styles.panelScroll}>
          {options.map((option) => {
            const member = members.find((candidate) => candidate.handle === option.handle);
            return (
              <Pressable
                key={option.handle}
                onPress={() => onPick(option.handle)}
                accessibilityRole="button"
                accessibilityLabel={`Mention ${option.label}`}
                style={({ pressed }) => [styles.panelRow, pressed && { backgroundColor: t.uiControlActiveBackground }]}
              >
                {member ? (
                  <MemberAvatar profile={member.profile} label={option.label} size={24} roster={roster} loadImage={loadImage} />
                ) : (
                  <View style={[styles.everyone, { backgroundColor: t.uiBgTertiary }]}>
                    <Codicon name="account" size={13} color={t.uiTextSecondary} />
                  </View>
                )}
                <View style={styles.panelText}>
                  <Text style={[TYPE.label, { color: t.uiTextPrimary }]}>{`@${option.handle}`}</Text>
                  <Text numberOfLines={1} style={[TYPE.micro, { color: t.uiTextTertiary }]}>
                    {option.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </Card>
  );
}

export const RoomComposer = memo(RoomComposerImpl);

const styles = StyleSheet.create({
  dock: { paddingHorizontal: SPACE.md, paddingTop: SPACE.xs, gap: SPACE.sm },
  utilityRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  mentionButton: { alignSelf: 'center', width: TOUCH, height: TOUCH, paddingHorizontal: 0 },
  spacer: { flex: 1 },
  unsent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
  },
  unsentBody: { flex: 1, gap: 2 },
  unsentRetry: { alignSelf: 'center' },
  panel: {
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: PANEL_MAX_HEIGHT,
    overflow: 'hidden',
  },
  panelScroll: { flexGrow: 0 },
  panelEmpty: { paddingHorizontal: SPACE.md, paddingVertical: SPACE.md, textAlign: 'center' },
  panelRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH, paddingHorizontal: SPACE.md },
  everyone: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  panelText: { flex: 1, minWidth: 0 },
});
