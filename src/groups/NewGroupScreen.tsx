/**
 * New group chat (apps/desktop/src/plugins/hermes-bots/create-dialog.tsx `CreateGroupChatDialog`): a
 * pushed screen that picks 2-6 bots, names the room and creates it. Cancelling leaves nothing behind -
 * the room exists only once Create succeeds.
 */

import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OverlayScreen } from '../app/overlay.tsx';
import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '../components/alert/index.ts';
import { StatefulButton } from '../components/button/index.ts';
import { Input } from '../components/input/index.ts';
import { BotAvatar } from '../bots/BotAvatar.tsx';
import { filterBots, type Bot } from '../bots/roster.ts';
import type { ChatController } from '../chat/controller.ts';
import { shallowEqual } from '../chat/selector.ts';
import { useChatSelector } from '../chat/useChatSelector.ts';
import { errorText } from '../gateway/http.ts';
import { SectionCard } from '../ui/beui/primitives.tsx';
import { Codicon } from '../ui/Codicon.tsx';
import { PAGE_INSET, ROUND, ROW_MIN_HEIGHT, SPACE, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import { useGroups } from './hooks.ts';
import type { GroupsModel } from './model.ts';
import { botMentionHandle, defaultGroupName, newGroupProblem, MAX_GROUP_MEMBERS, MAX_GROUP_NAME, type GroupRoom } from './rooms.ts';

type Props = {
  controller: ChatController;
  model: GroupsModel;
  onClose: () => void;
  onCreated: (room: GroupRoom) => void;
};

const DRIVER_UNAVAILABLE = 'Group driver unavailable. Update or reconnect the owning gateway.';

export default function NewGroupScreen({ controller, model, onClose, onCreated }: Props) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const { driver } = useGroups(model);
  const { visible, hidden } = useChatSelector(controller, (s) => s.roster, shallowEqual);
  const roster = useMemo(() => [...visible, ...hidden], [visible, hidden]);

  const [query, setQuery] = useState('');
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const creating = useRef(false);

  const selected = useMemo(
    () => selectedNames.map((botName) => roster.find((bot) => bot.name === botName)).filter((bot): bot is Bot => bot !== undefined),
    [selectedNames, roster],
  );
  const problem = newGroupProblem(selected);
  const atCap = selected.length >= MAX_GROUP_MEMBERS;
  const visibleRows = useMemo(() => filterBots(roster, query), [roster, query]);
  const placeholder = selected.length ? defaultGroupName(selected) : 'Group name';

  const toggle = (botName: string) =>
    setSelectedNames((prev) => (prev.includes(botName) ? prev.filter((n) => n !== botName) : prev.length >= MAX_GROUP_MEMBERS ? prev : [...prev, botName]));

  const submit = async () => {
    if (problem !== null || busy || creating.current) return;
    creating.current = true;
    setBusy(true);
    setError(null);
    try {
      const room = await model.create(name.trim() || defaultGroupName(selected), selected);
      onCreated(room);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      creating.current = false;
    }
  };

  if (driver === false) {
    return (
      <OverlayScreen title="New group chat" onBack={onClose} largeTitle>
        <View style={styles.unavailable}>
          <Alert variant="warning" open>
            <AlertIcon />
            <AlertContent>
              <AlertTitle>Group chats unavailable</AlertTitle>
              <AlertDescription>{DRIVER_UNAVAILABLE}</AlertDescription>
            </AlertContent>
          </Alert>
        </View>
      </OverlayScreen>
    );
  }

  const createLabel = selected.length ? `Create group (${selected.length})` : 'Create group';

  return (
    <OverlayScreen title="New group chat" onBack={busy ? () => undefined : onClose} largeTitle>
      <KeyboardAwareScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" bottomOffset={24}>
        <Text style={[TYPE.caption, { color: t.uiTextTertiary }]}>
          Pick 2 to 6 bots. Mention one with @name, or @everyone; a message with no mention goes to all of them.
        </Text>

        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Search bots to add…"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search bots to add"
        />

        {selected.length > 0 ? (
          <View style={styles.chips}>
            {selected.map((bot) => (
              <Pressable
                key={bot.name}
                onPress={() => toggle(bot.name)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${bot.label} from selection`}
                style={[styles.chip, { backgroundColor: t.uiBgTertiary, borderRadius: ROUND.pill }]}
              >
                <Text style={[TYPE.caption, { color: t.uiTextSecondary }]}>{bot.label}</Text>
                <Codicon name="close" size={11} color={t.uiTextTertiary} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <SectionCard>
          <ScrollView style={styles.list} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {visibleRows.length > 0 ? (
              visibleRows.map((bot) => {
                const checked = selectedNames.includes(bot.name);
                const disabled = !checked && atCap;
                return (
                  <Pressable
                    key={bot.name}
                    onPress={() => toggle(bot.name)}
                    disabled={disabled}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked, disabled }}
                    accessibilityLabel={bot.label}
                    style={({ pressed }) => [styles.botRow, pressed && !disabled && { backgroundColor: t.uiRowHoverBackground }, disabled && styles.dimmed]}
                  >
                    <BotAvatar name={bot.name} meta={bot.meta} hasAvatar={bot.hasAvatar} size={28} loadImage={controller.avatarDataFn} />
                    <View style={styles.botText}>
                      <Text numberOfLines={1} style={[TYPE.row, { color: t.uiTextPrimary }]}>
                        {bot.label}
                      </Text>
                      <Text numberOfLines={1} style={[TYPE.caption, { color: t.uiTextQuaternary }]}>
                        @{botMentionHandle(bot)}
                      </Text>
                    </View>
                    {checked ? (
                      <Codicon name="check" size={16} color={t.uiAccent} />
                    ) : (
                      <View style={[styles.checkbox, { borderColor: t.uiStrokeSecondary }]} />
                    )}
                  </Pressable>
                );
              })
            ) : (
              <Text style={[TYPE.caption, styles.noMatch, { color: t.uiTextTertiary }]}>{query.trim() ? `No bots match “${query.trim()}”` : 'No bots yet.'}</Text>
            )}
          </ScrollView>
        </SectionCard>

        {selected.length >= 2 && problem ? (
          <Alert variant="warning" open>
            <AlertIcon />
            <AlertContent>
              <AlertDescription>{problem}</AlertDescription>
            </AlertContent>
          </Alert>
        ) : null}

        <Input
          label="Group name"
          value={name}
          onChangeText={setName}
          maxLength={MAX_GROUP_NAME}
          placeholder={placeholder}
          disabled={busy}
          accessibilityLabel="Group name"
        />

        {error ? (
          <Alert variant="destructive" open>
            <AlertIcon />
            <AlertContent>
              <AlertDescription style={{ color: t.dtDestructive }} accessibilityLiveRegion="polite">
                {error}
              </AlertDescription>
            </AlertContent>
          </Alert>
        ) : null}
      </KeyboardAwareScrollView>

      <View style={[styles.footer, { borderTopColor: t.uiStrokeSecondary, paddingBottom: SPACE.md + insets.bottom }]}>
        <StatefulButton
          size="lg"
          style={{ alignSelf: 'stretch' }}
          state={busy ? 'loading' : 'idle'}
          loadingText={createLabel}
          disabled={problem !== null}
          onPress={() => void submit()}
          accessibilityLabel={createLabel}
          accessibilityState={{ disabled: problem !== null || busy, busy }}
        >
          {createLabel}
        </StatefulButton>
      </View>
    </OverlayScreen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs },
  list: { maxHeight: 280 },
  botRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: ROW_MIN_HEIGHT, paddingHorizontal: SPACE.lg },
  botText: { flex: 1, minWidth: 0 },
  dimmed: { opacity: 0.45 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1 },
  noMatch: { textAlign: 'center', paddingVertical: SPACE.lg },
  footer: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth },
  unavailable: { flex: 1, justifyContent: 'center', paddingHorizontal: PAGE_INSET },
});
