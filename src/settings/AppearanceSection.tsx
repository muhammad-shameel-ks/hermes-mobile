/**
 * Settings → Appearance: mode preference, skin, accent override and Chat Text
 * Size. Self-contained: it reads and writes through `useAppearance()` and paints
 * from `useTokens()`, so the Settings screen only mounts it. Ported from the
 * desktop's appearance-settings.tsx; UI Scale, translucency and the Marketplace
 * skin search have no phone counterpart.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '../components/button/index.ts';
import { Card } from '../components/card/index.ts';
import { Input } from '../components/input/index.ts';
import { CHAT_TEXT_SCALE_PRESETS } from '../ui/appearance.ts';
import { Codicon } from '../ui/Codicon.tsx';
import { normalizeHex, readableInk } from '../ui/color.ts';
import { tick } from '../ui/haptics.ts';
import { ROUND, SPACE, TYPE } from '../ui/native.ts';
import { accentsFor, baseColors, SKINS, type SkinName } from '../ui/skins.ts';
import { MONO, useTokens, type Tokens } from '../ui/tokens.ts';
import { useAppearance } from '../ui/ThemeProvider.tsx';
import { useSettings } from './context.tsx';
import { ListRow, SegmentedControl, SettingsContent, SettingsSection, ToggleRow } from './primitives.tsx';

const MODES = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
] as const;

export function AppearanceSection({ heading = true }: { heading?: boolean }) {
  const t = useTokens();
  const appearance = useAppearance();
  const { mode, skin, accent, chatTextScale, resolvedMode, renderedMode } = appearance;
  const { controller, snapshot } = useSettings();

  return (
    <SettingsContent>
      {heading ? (
        <Text accessibilityRole="header" style={[TYPE.section, styles.heading, { color: t.uiTextTertiary }]}>
          Appearance
        </Text>
      ) : null}

      <SettingsSection title="Display">
        <ListRow
          title="Mode"
          description="Pick a fixed mode or follow the system setting."
          action={<SegmentedControl options={MODES} value={mode} onChange={(next) => appearance.setMode(next)} />}
        />
      </SettingsSection>

      <SettingsSection title="Theme">
        <ListRow
          title="Skin"
          description="The palette and chrome Hermes paints with."
          action={
            <View style={styles.grid}>
              {SKINS.map((entry) => (
                <SkinCard
                  key={entry.name}
                  name={entry.name}
                  label={entry.label}
                  description={entry.description}
                  mode={resolvedMode}
                  active={entry.name === skin}
                  onPress={() => {
                    tick();
                    appearance.setSkin(entry.name);
                  }}
                />
              ))}
            </View>
          }
        />
        <ListRow
          title="Accent"
          description="Recolours the skin's accent and the surfaces mixed from it. Choosing another skin clears it."
          action={
            <AccentPicker
              skin={skin}
              resolvedMode={resolvedMode}
              renderedMode={renderedMode}
              accent={accent}
              onChange={(next) => {
                tick();
                appearance.setAccent(next);
              }}
            />
          }
        />
      </SettingsSection>

      <SettingsSection title="Chat">
        <ListRow
          title="Chat Text Size"
          description="Scales conversation text and the message editor. Menus and controls stay the same size."
          action={
            <View style={styles.chatSize}>
              <SegmentedControl
                options={CHAT_TEXT_SCALE_PRESETS.map((value) => ({ id: String(value), label: `${value}%` }))}
                value={String(chatTextScale)}
                onChange={(next) => appearance.setChatTextScale(Number(next))}
              />
              <View style={[styles.sample, { backgroundColor: t.uiChatBubbleBackground, borderColor: t.dtUserBubbleBorder }]}>
                <Text style={{ color: t.uiTextPrimary, fontSize: t.type.text, lineHeight: t.type.lineHeight }}>
                  The quick brown fox jumps over the lazy dog.
                </Text>
                <Text style={{ color: t.uiTextTertiary, fontSize: t.type.caption, lineHeight: t.type.captionLineHeight, marginTop: SPACE.xs }}>
                  {chatTextScale}% · caption
                </Text>
              </View>
            </View>
          }
        />
        <ToggleRow
          label="Message Reactions"
          description="iMessage-style emoji tapbacks — react to messages, and Hermes can react to yours."
          checked={snapshot.reactionsEnabled}
          onChange={(on) => void controller.setReactionsEnabled(on)}
        />
      </SettingsSection>
    </SettingsContent>
  );
}

function SkinCard({
  name,
  label,
  description,
  mode,
  active,
  onPress,
}: {
  name: SkinName;
  label: string;
  description: string;
  mode: 'light' | 'dark';
  active: boolean;
  onPress: () => void;
}) {
  const t = useTokens();
  return (
    <View style={styles.cardCell}>
      <Card
        variant="muted"
        size="compact"
        selected={active}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${description}`}
      >
        <View style={styles.cardBody}>
          <SkinPreview name={name} mode={mode} />
          <Text numberOfLines={1} style={[TYPE.label, { color: t.uiTextPrimary, marginTop: SPACE.sm }]}>
            {label}
          </Text>
          <Text numberOfLines={2} style={[TYPE.micro, { color: t.uiTextTertiary, marginTop: 2 }]}>
            {description}
          </Text>
        </View>
      </Card>
    </View>
  );
}

/** A miniature of the skin in the mode being painted: sidebar, two text lines and a bubble. */
function SkinPreview({ name, mode }: { name: SkinName; mode: 'light' | 'dark' }) {
  const c = baseColors(name, mode);
  return (
    <View style={[styles.preview, { backgroundColor: c.background, borderColor: c.border }]}>
      <View style={[styles.previewSide, { backgroundColor: c.sidebarBackground ?? c.muted, borderRightColor: c.sidebarBorder ?? c.border }]} />
      <View style={styles.previewBody}>
        <View style={[styles.line, { width: 40, height: 6, backgroundColor: c.foreground }]} />
        <View style={[styles.line, { width: 60, height: 5, backgroundColor: c.mutedForeground }]} />
        <View style={styles.previewBubbleRow}>
          <View style={[styles.line, { width: 40, height: 12, backgroundColor: c.userBubble ?? c.muted, borderColor: c.userBubbleBorder ?? c.border, borderWidth: StyleSheet.hairlineWidth }]} />
        </View>
      </View>
    </View>
  );
}

function AccentPicker({
  skin,
  resolvedMode,
  renderedMode,
  accent,
  onChange,
}: {
  skin: SkinName;
  resolvedMode: 'light' | 'dark';
  renderedMode: 'light' | 'dark';
  accent: string | null;
  onChange: (accent: string | null) => void;
}) {
  const t = useTokens();
  const swatches = accentsFor(renderedMode);
  const own = baseColors(skin, resolvedMode).primary;
  const custom = accent !== null && !swatches.some((swatch) => swatch.hex.toLowerCase() === accent);
  const [draft, setDraft] = useState('');
  const draftHex = normalizeHex(draft);

  const submit = () => {
    if (draftHex) {
      onChange(draftHex);
      setDraft('');
    }
  };

  return (
    <View style={styles.accent}>
      <View style={styles.swatches}>
        <Swatch t={t} name="Skin default" hex={own} active={accent === null} onPress={() => onChange(null)} />
        {swatches.map((swatch) => (
          <Swatch key={swatch.id} t={t} name={swatch.name} hex={swatch.hex} active={accent === swatch.hex.toLowerCase()} onPress={() => onChange(swatch.hex)} />
        ))}
        {custom ? <Swatch t={t} name="Custom" hex={accent} active onPress={() => onChange(accent)} /> : null}
      </View>
      <View style={styles.customRow}>
        <Input
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={submit}
          placeholder="#rrggbb"
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          maxLength={9}
          returnKeyType="done"
          accessibilityLabel="Custom accent colour"
          error={draft !== '' && !draftHex}
          className="flex-1"
          style={[styles.hexInput, { fontFamily: MONO }]}
        />
        <Button variant="secondary" size="md" disabled={!draftHex} onPress={submit}>
          Apply
        </Button>
      </View>
    </View>
  );
}

function Swatch({ t, name, hex, active, onPress }: { t: Tokens; name: string; hex: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={4}
      style={[styles.swatch, { backgroundColor: hex, borderColor: active ? t.uiTextPrimary : t.uiStrokeSecondary, borderWidth: active ? 2 : StyleSheet.hairlineWidth }]}
    >
      {active ? <Codicon name="check" size={14} color={readableInk(hex)} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { paddingVertical: SPACE.md },
  grid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -SPACE.xs },
  chatSize: { width: '100%', gap: SPACE.md },
  cardCell: { width: '50%', padding: SPACE.xs },
  cardBody: { paddingHorizontal: SPACE.sm },
  preview: { height: 80, overflow: 'hidden', flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: ROUND.control },
  previewSide: { width: 36, borderRightWidth: StyleSheet.hairlineWidth },
  previewBody: { flex: 1, padding: SPACE.sm, gap: 6 },
  previewBubbleRow: { marginTop: 'auto', alignItems: 'flex-end' },
  line: { borderRadius: ROUND.pill },
  accent: { width: '100%', gap: SPACE.md },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
  swatch: { width: 32, height: 32, borderRadius: ROUND.pill, alignItems: 'center', justifyContent: 'center' },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  hexInput: { fontSize: 13 },
  sample: { borderWidth: StyleSheet.hairlineWidth, borderRadius: ROUND.card, padding: SPACE.md },
});
