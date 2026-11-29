/**
 * The chat root: app bar, transcript and composer for whichever chat is open.
 *
 * `TranscriptPane` owns stick-to-bottom and a floating pill jumps back to it;
 * our transcript stays the source of truth - each row renders our own message
 * by id, and a stream delta re-renders only the pane rather than this screen.
 *
 * This screen never reads the open transcript: it subscribes to the chat's
 * coarse state (`chatMeta`) and the chrome's slices, so it stays still while a
 * turn streams and only the TranscriptPane re-renders per token.
 */

import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { TextInputInstance } from '@rn-instances';
import { KeyboardPaddedView } from '../ui/KeyboardPaddedView.tsx';
import { PromptInput, type PromptAction, type PromptAttachment } from '../components/prompt-input/index.ts';
import { Button } from '../components/button/index.ts';
import { Card } from '../components/card/index.ts';
import { Loader } from '../components/loader/index.ts';
import { BotAvatar } from '../bots/BotAvatar.tsx';
import { faceMood } from '../bots/face.ts';
import type { Bot } from '../bots/roster.ts';
import type { GatewayApi } from '../gateway/api.ts';
import type { LinkState } from '../gateway/link.ts';
import type { DraftStore } from '../store/drafts.ts';
import { IconButton } from '../ui/beui/primitives.tsx';
import { Codicon } from '../ui/Codicon.tsx';
import { SPACE, TYPE } from '../ui/native.ts';
import { useTokens, type Tokens } from '../ui/tokens.ts';
import { BackendPopover, useBackendMenu } from './BackendPopover.tsx';
import { ChatBackdrop } from './ChatBackdrop.tsx';
import { ChatStatusRow } from './ChatStatusRow.tsx';
import { ATTACH_WHILE_RUNNING, type ComposerAttachment } from './attachments.ts';
import { useAutoSpeakReplies } from './autoSpeak.ts';
import { chatEnv, chatMeta, sameModel } from './chatSlices.ts';
import { DRAFT_KEY, type ChatController } from './controller.ts';
import { ComposerSheets } from './ComposerSheets.tsx';
import { useDictation } from './dictation.ts';
import { DictationActivity, MicButton, PlaybackActivity } from './DictationControls.tsx';
import { FOLLOW_UP_PLACEHOLDERS, NEW_SESSION_PLACEHOLDERS } from './intro.ts';
import { EditBanner, MessageActionsProvider, useEditingText, useMessageChrome, type MessageEdit } from './messageChrome.tsx';
import { ModelPicker, type ModelPickerView } from './ModelPicker.tsx';
import { effortPillLabel, modelPillLabel, type ModelSelection } from './models.ts';
import { RestoredDraftNotice } from './RestoredDraftNotice.tsx';
import { shallowEqual } from './selector.ts';
import { uiSlash, type SlashUi } from './slash.ts';
import { StackIcon } from './StatusRows.tsx';
import { StatusStack } from './StatusStack.tsx';
import { TranscriptPane } from './TranscriptPane.tsx';
import { useAttachments } from './useAttachments.ts';
import { useComposerDraft } from './useComposerDraft.ts';
import { useComposerTriggers, type ComposerSheet } from './useComposerTriggers.ts';
import { useImeBack } from './useImeBack.ts';
import { useChatSelector } from './useChatSelector.ts';
import { useGatewayHealth } from './useGatewayHealth.ts';
import { useSttSettings } from './useSttSettings.ts';

/** the composer dock's top padding: the picker sits on the surface, not the dock */
const COMPOSER_DOCK_TOP = 6;

/** the + menu's attach sources; the camera a phone has joins the desktop's files and images */
const COMPOSER_ACTIONS: PromptAction[] = [
  { value: 'files', label: 'Files…' },
  { value: 'photos', label: 'Images…' },
  { value: 'camera', label: 'Take photo…' },
];

type Props = {
  controller: ChatController;
  bot: Bot | null;
  profileLabel: string;
  onOpenDrawer: () => void;
  onProfile: () => void;
};

const selectCurrentModel = (controller: ChatController) => () => controller.currentModel();

function ChatScreen({ controller, bot, profileLabel, onOpenDrawer, onProfile }: Props) {
  const t = useTokens();
  const meta = useChatSelector(controller, chatMeta, shallowEqual);
  const { link, models, personality, defaultEffort, reactionsEnabled, openingBot } = useChatSelector(controller, chatEnv, shallowEqual);
  const currentModelOf = useMemo(() => selectCurrentModel(controller), [controller]);
  const currentModel = useChatSelector(controller, currentModelOf, sameModel);
  const { running } = meta;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dock, setDock] = useState({ top: 0, height: 0 });
  const closePicker = useCallback(() => setPickerOpen(false), []);
  const [sheet, setSheet] = useState<ComposerSheet | null>(null);
  const gateway = useGatewayHealth(controller, link, meta.profile, !meta.isBotChat);
  const backendMenu = useBackendMenu(meta.isBotChat);
  useImeBack({ sheetOpen: sheet !== null, closeSheet: sheet?.dismiss, reorderKey: pickerOpen ? 'picker' : backendMenu.open ? 'backend' : null });
  const sheetScope = useMemo(() => ({ request: controller.request, sessionId: meta.runtimeId, profile: meta.profile }), [controller, meta.runtimeId, meta.profile]);
  const [pickerView, setPickerView] = useState<ModelPickerView>('models');
  const openPicker = useCallback(
    (view: ModelPickerView = 'models') => {
      setPickerView(view);
      setPickerOpen(true);
      if (!models.providers.length || models.error) void controller.refreshModels();
    },
    [controller, models.providers.length, models.error],
  );
  const openUi = useCallback(
    (ui: SlashUi) => {
      if (ui === 'model') return openPicker();
      Keyboard.dismiss();
      if (ui === 'sessions') onOpenDrawer();
      else onProfile();
    },
    [openPicker, onOpenDrawer, onProfile],
  );
  const notify = useCallback((text: string) => controller.notify(text), [controller]);
  const chrome = useMessageChrome(controller, meta.key, reactionsEnabled);
  const autoSpeakFailed = useCallback(() => controller.notify('Read aloud failed'), [controller]);
  useAutoSpeakReplies(controller, chrome.actions.voice, autoSpeakFailed);
  const newChat = useCallback(() => controller.newChat(), [controller]);
  const retryLink = useCallback(() => controller.retryLink(), [controller]);
  const onDockLayout = useCallback((e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setDock((previous) => (previous.top === y && previous.height === height ? previous : { top: y, height }));
  }, []);
  const onQueue = useCallback((text: string) => controller.queueMessage(text), [controller]);
  const onSend = useCallback(
    (text: string, attachments: ComposerAttachment[]) => {
      const ui = attachments.length === 0 ? uiSlash(text) : null;
      if (ui) openUi(ui);
      else void controller.send(text, attachments);
    },
    [controller, openUi],
  );
  const onStop = useCallback(() => void controller.stop(), [controller]);
  const onModelPicker = useCallback(() => openPicker('models'), [openPicker]);
  const onEffortPicker = useCallback(() => openPicker('effort'), [openPicker]);
  const onRefreshModels = useCallback(() => void controller.refreshModels(true), [controller]);
  const onSelectModel = useCallback(
    (selection: ModelSelection, options?: { confirm?: boolean }) => controller.selectModel(selection, options),
    [controller],
  );
  const onEffort = useCallback((effort: string) => void controller.setEffort(effort), [controller]);

  const title = meta.isBotChat && bot ? bot.label : meta.title || (meta.key === 'draft' ? 'New session' : 'Untitled session');
  // the registry's "Bot Chat" title is plumbing, not chrome: a bot's app bar is its face and name
  const subtitle = meta.isBotChat ? null : profileLabel;
  const avatar = useMemo(
    () =>
      meta.isBotChat && bot ? (
        <BotAvatar name={bot.name} meta={bot.meta} hasAvatar={bot.hasAvatar} size={28} loadImage={controller.avatarDataFn} mood={faceMood(running, bot.working)} />
      ) : null,
    [meta.isBotChat, bot, controller, running],
  );

  return (
    <KeyboardPaddedView style={[styles.root, { backgroundColor: t.uiChatSurfaceBackground }]}>
      <ChatBackdrop />
      <View style={styles.root}>
        <AppBar t={t} title={title} subtitle={subtitle} avatar={avatar} onOpenDrawer={onOpenDrawer} onNewChat={newChat} />
        <LinkBanner link={link} onRetry={retryLink} />

        <MessageActionsProvider value={chrome.actions}>
          <TranscriptPane controller={controller} meta={meta} bot={bot} opening={openingBot !== null} personality={personality} />
        </MessageActionsProvider>

        <StatusStack controller={controller} busy={running} />

        <View onLayout={onDockLayout}>
          <Composer
            t={t}
            drafts={controller.drafts}
            api={controller.api}
            profile={meta.profile}
            session={meta.key}
            running={running}
            disabled={link.kind !== 'open' || meta.loading}
            botLabel={meta.isBotChat && bot ? bot.label : null}
            followUp={meta.hasMessages}
            edit={chrome.edit}
            modelLabel={modelPillLabel(currentModel?.model)}
            effortLabel={effortPillLabel(models.providers, currentModel)}
            onSheet={setSheet}
            onQueue={onQueue}
            onSend={onSend}
            onStop={onStop}
            onNotice={notify}
            onModelPicker={onModelPicker}
            onEffortPicker={onEffortPicker}
          />
          <ChatStatusRow
            t={t}
            health={gateway.health}
            profileLabel={profileLabel}
            botChat={meta.isBotChat}
            backendOpen={backendMenu.open}
            onProfile={onProfile}
            onBackend={backendMenu.show}
          />
        </View>

        <ComposerSheets sheet={sheet} scope={sheetScope} bottom={dock.height - COMPOSER_DOCK_TOP + 4} available={dock.top - 56} onUi={openUi} />
        {chrome.sheets}

        <ModelPicker
          visible={pickerOpen}
          view={pickerView}
          defaultEffort={defaultEffort}
          bottom={dock.height - COMPOSER_DOCK_TOP}
          available={dock.top - 56}
          catalog={models}
          current={currentModel}
          onClose={closePicker}
          onRefresh={onRefreshModels}
          onSelect={onSelectModel}
          onEffort={onEffort}
        />

        <BackendPopover
          visible={backendMenu.open}
          anchor={backendMenu.anchor}
          controller={controller}
          link={link}
          profile={meta.profile}
          model={gateway}
          onClose={backendMenu.close}
        />
      </View>
    </KeyboardPaddedView>
  );
}

export default memo(ChatScreen);

const AppBar = memo(function AppBar({
  t,
  title,
  subtitle,
  avatar,
  onOpenDrawer,
  onNewChat,
}: {
  t: Tokens;
  title: string;
  subtitle: string | null;
  avatar: ReactNode;
  onOpenDrawer: () => void;
  onNewChat: () => void;
}) {
  const stroke = t.uiTextSecondary;
  return (
    <View style={[styles.appBar, { borderBottomColor: t.uiStrokeQuaternary }]}>
      <IconButton icon="list-flat" label="Open sessions and bots" onPress={onOpenDrawer} color={stroke} />
      <View style={styles.titleBlock}>
        <View style={styles.titleLine}>
          {avatar}
          <Text
            numberOfLines={1}
            style={[TYPE.row, { flexShrink: 1, color: t.uiTextPrimary, fontWeight: '600', letterSpacing: -0.2 }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text numberOfLines={1} style={[TYPE.caption, { color: t.uiTextTertiary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <IconButton icon="edit" label="New session" onPress={onNewChat} color={stroke} />
    </View>
  );
});

const LinkBanner = memo(function LinkBanner({ link, onRetry }: { link: LinkState; onRetry: () => void }) {
  const t = useTokens();
  if (link.kind === 'open' || link.kind === 'paused' || link.kind === 'signed-out') return null;
  const text =
    link.kind === 'connecting'
      ? 'Connecting to the gateway…'
      : link.kind === 'waiting'
        ? 'Connection lost. Reconnecting…'
        : link.detail;
  return (
    <Card
      variant="muted"
      size="compact"
      className="flex-row items-center"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.sm,
        marginHorizontal: SPACE.md,
        marginVertical: SPACE.sm,
        paddingHorizontal: SPACE.lg,
        paddingVertical: SPACE.sm,
      }}
    >
      {link.kind === 'connecting' ? <Loader size={16} label="Connecting" color={t.uiTextSecondary} /> : null}
      <Text style={[TYPE.caption, { color: t.uiTextSecondary, flex: 1 }]} numberOfLines={2}>
        {text}
      </Text>
      {link.kind === 'waiting' ? (
        <Button variant="ghost" size="sm" onPress={onRetry}>
          Retry now
        </Button>
      ) : null}
    </Card>
  );
});

const Composer = memo(function Composer({
  t,
  drafts,
  api,
  profile,
  session,
  running,
  disabled,
  botLabel,
  followUp,
  edit,
  modelLabel,
  effortLabel,
  onSend,
  onSheet,
  onQueue,
  onStop,
  onNotice,
  onModelPicker,
  onEffortPicker,
}: {
  t: Tokens;
  drafts: DraftStore;
  api: GatewayApi;
  profile: string;
  session: string;
  running: boolean;
  disabled: boolean;
  botLabel: string | null;
  followUp: boolean;
  edit: MessageEdit;
  modelLabel: string;
  /** the reasoning pill's text; null hides it for a model with no effort control */
  effortLabel: string | null;
  onSend: (text: string, attachments: ComposerAttachment[]) => void;
  onSheet: (sheet: ComposerSheet | null) => void;
  onQueue: (text: string) => void;
  onStop: () => void;
  onNotice: (text: string) => void;
  onModelPicker: () => void;
  onEffortPicker: () => void;
}) {
  const { text, setText, clear } = useComposerDraft(drafts, profile, session);
  const inputRef = useRef<TextInputInstance>(null);
  const triggers = useComposerTriggers({ text, setText, inputRef, onSheet });
  useEditingText(edit, text, setText, () => inputRef.current?.focus());
  const attachments = useAttachments(onNotice);
  const stt = useSttSettings(api, profile);
  const dictation = useDictation({ getText: () => text, setText, onNotice, ...stt });
  const [seed] = useState(() => Math.floor(Math.random() * 100000));
  const hasPayload = text.trim() !== '' || attachments.items.length > 0;
  const canSend = hasPayload && !disabled;
  const showStop = running && !hasPayload;
  const placeholders = followUp ? FOLLOW_UP_PLACEHOLDERS : NEW_SESSION_PLACEHOLDERS;
  const placeholder = running ? 'Steer the running turn…' : botLabel ? `Message ${botLabel}` : placeholders[seed % placeholders.length];
  const promptAttachments = useMemo<PromptAttachment[]>(
    () => attachments.items.map((attachment) => ({ id: attachment.id, label: attachment.label })),
    [attachments.items],
  );
  const onComposerAction = useCallback(
    (action: string) => {
      if (action === 'files') attachments.pickFiles();
      else if (action === 'photos') attachments.pickPhotos();
      else attachments.takePhoto();
    },
    [attachments],
  );

  const submit = (value: string) => {
    if (!canSend) return;
    if (edit.target) {
      void edit.submit(value);
      Keyboard.dismiss();
      return;
    }
    if (running && attachments.items.length > 0) {
      onNotice(ATTACH_WHILE_RUNNING);
      return;
    }
    dictation.cancel();
    onSend(value, attachments.items);
    clear();
    attachments.clear();
    Keyboard.dismiss();
  };
  // desktop controls.tsx: the secondary mid-turn action, while the primary button steers
  const queue = () => {
    if (!canSend) return;
    onQueue(text);
    clear();
  };

  return (
    <View style={styles.composerDock}>
      {session === DRAFT_KEY ? <RestoredDraftNotice drafts={drafts} profile={profile} liveText={text} /> : null}
      <EditBanner edit={edit} />
      {dictation.status !== 'idle' ? (
        <View style={styles.dictationRow}>
          <DictationActivity dictation={dictation} />
        </View>
      ) : (
        <PlaybackActivity style={styles.dictationRow} />
      )}
      <PromptInput
        ref={inputRef}
        value={text}
        onValueChange={triggers.onChangeText}
        onSelectionChange={triggers.onSelectionChange}
        onSubmit={submit}
        loading={showStop}
        onStop={onStop}
        restoreOnStop={false}
        attachments={promptAttachments}
        onRemoveAttachment={attachments.remove}
        actions={COMPOSER_ACTIONS}
        onAction={onComposerAction}
        onVoice={dictation.available && dictation.status === 'idle' ? dictation.toggle : undefined}
        maxRows={6}
        placeholder={placeholder}
        accessibilityLabel="Message"
        accessibilityHint={placeholder}
        editable={!disabled && dictation.status === 'idle'}
        disabled={disabled}
      />
      {/* the model and effort pills stay beside the composer, out of the field's thumb path */}
      <View style={styles.composerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Model: ${modelLabel}`}
          onPress={onModelPicker}
          hitSlop={6}
          style={({ pressed }) => [styles.modelPill, { borderRadius: t.radius.full, backgroundColor: pressed ? t.uiControlActiveBackground : t.uiControlHoverBackground }]}
        >
          <Text style={[styles.modelPillText, { color: t.uiTextSecondary }]} numberOfLines={1}>
            {modelLabel}
          </Text>
          <Codicon name="chevron-down" size={12} color={t.uiTextTertiary} style={{ opacity: 0.7 }} />
        </Pressable>
        {effortLabel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Thinking: ${effortLabel}`}
            onPress={onEffortPicker}
            hitSlop={6}
            style={({ pressed }) => [styles.effortPill, { borderRadius: t.radius.full, backgroundColor: pressed ? t.uiControlActiveBackground : t.uiControlHoverBackground }]}
          >
            <Text style={[styles.modelPillText, { color: t.uiTextSecondary }]} numberOfLines={1}>
              {effortLabel}
            </Text>
          </Pressable>
        ) : null}
        <View style={styles.toolbarSpacer} />
        {dictation.available && (dictation.status !== 'idle' || hasPayload) ? <MicButton dictation={dictation} disabled={disabled} /> : null}
        {running && canSend ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Queue message"
            onPress={queue}
            hitSlop={6}
            style={({ pressed }) => [styles.ghostButton, { borderRadius: t.radius.md }, pressed && { backgroundColor: t.uiControlHoverBackground }]}
          >
            <StackIcon name="layers" size={18} color={t.uiTextTertiary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleBlock: { flex: 1, alignItems: 'center', paddingHorizontal: 4, gap: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  // phone composer: the beUI prompt surface, with the model and effort pills on the row beneath
  composerDock: { paddingHorizontal: 12, paddingTop: COMPOSER_DOCK_TOP, paddingBottom: 8 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  toolbarSpacer: { flex: 1 },
  dictationRow: { paddingBottom: 6 },
  ghostButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  modelPill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, maxWidth: 200, flexShrink: 1 },
  effortPill: { height: 36, paddingHorizontal: 12, justifyContent: 'center', flexShrink: 0 },
  modelPillText: { fontSize: 14, fontWeight: '500', flexShrink: 1 },
});
