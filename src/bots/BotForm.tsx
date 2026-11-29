/**
 * New bot and Edit: a pushed screen with the avatar editor, a name (a title when
 * editing) and a description (issue "Bot Mode surface design on a phone"). A new
 * bot is created on Create only - cancelling leaves nothing behind - clones the
 * default profile, and kicks off its Bot Chat with the desktop's introduction.
 * SOUL editing and the capability editor are later work.
 */

import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { OverlayScreen } from '../app/overlay.tsx';
import { Alert, AlertContent, AlertDescription, AlertIcon } from '../components/alert/index.ts';
import { StatefulButton } from '../components/button/index.ts';
import { Input } from '../components/input/index.ts';
import { Loader } from '../components/loader/index.ts';
import type { ChatController } from '../chat/controller.ts';
import { SectionCard } from '../ui/beui/primitives.tsx';
import { PAGE_INSET, ROUND, SPACE, TOUCH, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import type { AvatarApi } from './avatarApi.ts';
import AvatarPicker from './AvatarPicker.tsx';
import { BotAvatar, primeAvatar } from './BotAvatar.tsx';
import { botAppearance } from './face.ts';
import { editedLook, isBackfilledFacePng, type EditableLook } from './look.ts';
import { slugifyProfileName, type Bot } from './roster.ts';

type Props = {
  /** absent for a new bot */
  bot: Bot | null;
  controller: ChatController;
  api: AvatarApi;
  /** profile names already taken, for the new-bot name check */
  takenNames: ReadonlySet<string>;
  onClose: () => void;
  /** a bot was created, so the screen behind can step aside too */
  onCreated?: () => void;
};

const noImage = async () => null;

export default function BotForm({ bot, controller, api, takenNames, onClose, onCreated }: Props) {
  const t = useTokens();
  const [label, setLabel] = useState(bot?.label ?? '');
  const [description, setDescription] = useState(bot?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const appearance = bot ? botAppearance(bot.name, bot.meta) : { shape: 'blobatar', color: null };
  const [shape, setShape] = useState(appearance.shape);
  const [color, setColor] = useState<string | null>(appearance.color);
  const [image, setImage] = useState<string | null>(null);
  const [opened, setOpened] = useState<EditableLook>({ ...appearance, image: null, title: bot?.label ?? '' });
  // an existing picture has to arrive before the look can be edited or compared
  const [ready, setReady] = useState(!bot?.hasAvatar);

  useEffect(() => {
    if (!bot?.hasAvatar) return;
    let live = true;
    void controller.avatarData(bot.name).then((data) => {
      if (!live) return;
      const picture = data && !isBackfilledFacePng(data) ? data : null;
      setImage(picture);
      setOpened((prev) => ({ ...prev, image: picture }));
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [bot, controller]);

  const slug = slugifyProfileName(label);
  const taken = !bot && slug !== '' && takenNames.has(slug);
  const valid = ready && (bot ? label.trim() !== '' : slug !== '' && !taken);
  const pickerName = bot?.name ?? (slug || 'agent');

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const started = Date.now();
    const look = bot ? editedLook(opened, { shape, color, image, title: label }) : null;
    const ok = bot
      ? await controller.editBot(bot, { label, description }, look)
      : await controller.createBot({ label, description }, { shape, color, image });
    if (!ok) {
      // notices draw behind a pushed screen, so the reason is shown here
      const notice = controller.getSnapshot().notice;
      setError(notice && notice.at >= started ? notice.text : 'Could not save. Try again.');
      controller.clearNotice();
      setBusy(false);
      return;
    }
    if (bot && look && 'image' in look) primeAvatar(bot.name, look.image ?? null);
    onClose();
    if (!bot) onCreated?.();
  };

  const action = bot ? 'Save' : 'Create';
  const disabled = !valid || busy;

  return (
    <OverlayScreen
      title={bot ? 'Edit profile' : 'New bot'}
      onBack={busy ? () => undefined : onClose}
      largeTitle
      trailing={
        <StatefulButton
          size="md"
          style={{ alignSelf: 'center' }}
          state={busy ? 'loading' : 'idle'}
          loadingText={action}
          disabled={disabled}
          onPress={() => void submit()}
          accessibilityLabel={bot ? 'Save' : 'Create bot'}
          accessibilityState={{ disabled, busy }}
        >
          {action}
        </StatefulButton>
      }
    >
      <KeyboardAwareScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" bottomOffset={24}>
        <View style={styles.identity}>
          <BotAvatar
            name={pickerName}
            meta={{ shape, color: color ?? undefined, custom: true }}
            hasAvatar={false}
            image={image}
            size={bot ? 64 : 56}
            loadImage={noImage}
          />
          <Text style={[TYPE.caption, { color: t.uiTextTertiary, flex: 1 }]}>
            {bot
              ? `Appearance and role for ${bot.label} (${bot.name}).`
              : 'A named teammate with its own memory, skills, and chat. It can message your other agents.'}
          </Text>
        </View>

        {ready ? (
          <AvatarPicker
            api={api}
            color={color}
            image={image}
            shape={shape}
            onColor={setColor}
            onImage={setImage}
            onShape={setShape}
            seed={{ name: pickerName, title: label, description }}
          />
        ) : (
          <Loader variant="spinner" size={20} color={t.uiTextTertiary} label="Loading appearance" style={styles.loading} />
        )}

        <SectionCard>
          <View style={styles.form}>
            <Input
              label={bot ? 'Title' : 'Name'}
              value={label}
              onChangeText={setLabel}
              placeholder={bot ? bot.label : 'Scout'}
              disabled={busy}
              autoFocus={!bot}
              returnKeyType="next"
              accessibilityLabel={bot ? 'Bot title' : 'Bot name'}
              error={!bot && taken ? `An agent named "${slug}" already exists.` : undefined}
              success={!bot && slug !== '' && !taken}
            />
            {!bot && slug && !taken ? (
              <Text style={[TYPE.caption, { color: t.uiTextQuaternary, paddingHorizontal: SPACE.xs }]}>{`Profile ${slug}`}</Text>
            ) : null}

            <View style={styles.description}>
              <Text style={[TYPE.label, { color: t.uiTextPrimary, paddingHorizontal: SPACE.xs }]}>Description</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="What should this bot help with?"
                placeholderTextColor={t.uiTextQuaternary}
                style={[
                  TYPE.body,
                  styles.descriptionInput,
                  { color: t.uiTextPrimary, backgroundColor: t.uiBgEditor, borderColor: t.uiStrokeSecondary, borderRadius: ROUND.control },
                ]}
                editable={!busy}
                multiline
                accessibilityLabel="Bot description"
              />
            </View>
          </View>
        </SectionCard>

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
    </OverlayScreen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.lg, paddingBottom: SPACE.xxxl, gap: SPACE.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.xs },
  loading: { paddingVertical: SPACE.xxl },
  form: { gap: SPACE.md, padding: SPACE.lg },
  description: { gap: SPACE.xs },
  descriptionInput: {
    minHeight: TOUCH * 2,
    maxHeight: 160,
    borderWidth: 1,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.md,
    textAlignVertical: 'top',
  },
});
