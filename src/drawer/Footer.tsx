/**
 * The drawer's footer chips (issue #12): the gateway's health and the active profile, where the desktop's
 * statusbar keeps its connection and profile switchers (apps/desktop/src/app/chat/sidebar/
 * connection-switcher.tsx, profile-dropdown-switcher.tsx, components/ui/profile-glyph.tsx), then
 * Settings (Sign out lives in Settings > Connection). beUI ghost surfaces at the native touch size, a
 * lead glyph and a trailing chevron where a menu opens.
 */

import { memo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { profileColor } from '../bots/face.ts';
import type { ChatController } from '../chat/controller.ts';
import { shallowEqual } from '../chat/selector.ts';
import { useChatSelector } from '../chat/useChatSelector.ts';
import { ButtonRoot } from '../components/button/button.tsx';
import { Codicon } from '../ui/Codicon.tsx';
import { SPACE, TOUCH, TYPE } from '../ui/native.ts';
import { MONO, useTokens } from '../ui/tokens.ts';
import { connectionGlyphName, connectionKind } from './connectionGlyph.ts';
import { footerSlice } from './drawerSlices.ts';
import { profileColorSoft, profileInitial } from './profileGlyph.ts';

type Props = {
  controller: ChatController;
  connectionLabel: string;
  connectionUrl: string;
  profileLabel: string;
  /** desktop statusbar `profile-switcher`: shown only while the sessions list is, never in Bot Mode */
  showProfile: boolean;
  onProfileChip: () => void;
  onSettings: () => void;
};

/** `ProfileGlyph`: the default profile is the home glyph, any other a soft tint of its colour carrying its initial */
function ProfileGlyph({ name, label }: { name: string; label: string }) {
  const t = useTokens();
  const color = profileColor(name);
  if (!color) {
    return (
      <View style={styles.glyph}>
        <Codicon name="home" size={15} color={t.uiTextQuaternary} />
      </View>
    );
  }
  return (
    <View style={[styles.glyph, { borderRadius: 3, backgroundColor: profileColorSoft(color, 22) }]}>
      <Text allowFontScaling={false} style={{ color, fontSize: 9, lineHeight: 11, fontWeight: '600' }}>
        {profileInitial(label)}
      </Text>
    </View>
  );
}

/** A ghost beUI button surface sized to the 48-point touch target, holding arbitrary chip content. */
function Chip({
  accessibilityLabel,
  onPress,
  children,
}: {
  accessibilityLabel?: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  return (
    <ButtonRoot
      variant="ghost"
      size="md"
      hitSlop={0}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="min-h-12 gap-1.5 px-3"
    >
      {children}
    </ButtonRoot>
  );
}

export const Footer = memo(function Footer({ controller, connectionLabel, connectionUrl, profileLabel, showProfile, onProfileChip, onSettings }: Props) {
  const t = useTokens();
  const { link, profile: profileName } = useChatSelector(controller, footerSlice, shallowEqual);
  const healthy = link.kind === 'open';
  const health = healthy ? t.uiSuccess : link.kind === 'connecting' ? t.uiTextTertiary : t.dtDestructive;

  return (
    <View style={styles.footer}>
      <View style={styles.chip} accessible accessibilityLabel={`Gateway ${connectionLabel}, ${healthy ? 'connected' : link.kind === 'connecting' ? 'connecting' : 'not connected'}`}>
        <View style={styles.glyph}>
          <Codicon name={connectionGlyphName(connectionKind(connectionUrl))} size={15} color={t.uiTextQuaternary} />
        </View>
        <Text numberOfLines={1} style={[TYPE.label, styles.chipText, { color: t.uiTextSecondary, fontFamily: MONO, maxWidth: 128 }]}>
          {connectionLabel}
        </Text>
        <View style={[styles.health, { backgroundColor: health }]} />
      </View>
      {showProfile ? (
        <Chip accessibilityLabel={`Active profile ${profileLabel}`} onPress={onProfileChip}>
          <ProfileGlyph name={profileName} label={profileLabel} />
          <Text numberOfLines={1} style={[TYPE.label, styles.chipText, { color: t.uiTextSecondary, maxWidth: 96 }]}>
            {profileLabel}
          </Text>
          <View style={{ opacity: 0.6 }}>
            <Codicon name="chevron-down" size={14} color={t.uiTextSecondary} />
          </View>
        </Chip>
      ) : null}
      <Chip accessibilityLabel="Settings" onPress={onSettings}>
        <View style={styles.glyph}>
          <Codicon name="settings-gear" size={15} color={t.uiTextSecondary} />
        </View>
        <Text style={[TYPE.label, styles.chipText, { color: t.uiTextSecondary }]}>Settings</Text>
      </Chip>
    </View>
  );
});

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: SPACE.xs, paddingTop: SPACE.xs },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: SPACE.md },
  chipText: { flexShrink: 1 },
  glyph: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  health: { width: 7, height: 7, borderRadius: 3.5, marginLeft: 2 },
});
