/**
 * The room's app bar: back, an overlapping face stack of its members, the room name with its member-count
 * caption, then Stop and the overflow menu. Built from beUI's IconButton and Button at the native touch
 * size; it mirrors ChatScreen's AppBar (avatar beside the title, a subtitle under it) since
 * OverlayScreen's one-line title has no room for the caption or the stack.
 */
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Bot } from '../../bots/roster.ts';
import { Button } from '../../components/button/index.ts';
import { IconButton, useBeuiColors } from '../../ui/beui/primitives.tsx';
import { ROUND, SPACE, TOUCH, TYPE } from '../../ui/native.ts';
import { useTokens } from '../../ui/tokens.ts';
import type { GroupMember } from '../rooms.ts';
import { MemberAvatar } from './MemberAvatar.tsx';

const FACE_SIZE = 24;
const FACE_OVERLAP = 8;
const MAX_FACES = 3;

type Props = {
  title: string;
  members: readonly GroupMember[];
  roster: Readonly<Record<string, Bot>>;
  loadImage: (name: string) => Promise<string | null>;
  stopEnabled: boolean;
  onBack: () => void;
  onStop: () => void;
  onOverflow: () => void;
};

function RoomHeaderImpl({ title, members, roster, loadImage, stopEnabled, onBack, onStop, onOverflow }: Props) {
  const t = useTokens();
  const colors = useBeuiColors();
  const ink = colors.foreground ?? t.uiTextPrimary;
  const shown = members.slice(0, MAX_FACES);
  const extra = members.length - shown.length;

  return (
    <View style={[styles.header, { borderBottomColor: t.uiStrokeSecondary }]}>
      <IconButton icon="chevron-left" label="Back" onPress={onBack} color={ink} />

      <View style={styles.titleBlock}>
        <View style={styles.titleLine}>
          {shown.length > 0 ? (
            <View style={styles.stack}>
              {shown.map((member, index) => (
                <View
                  key={member.memberId}
                  style={[styles.face, { marginLeft: index === 0 ? 0 : -FACE_OVERLAP, zIndex: shown.length - index, borderColor: t.uiChatSurfaceBackground }]}
                >
                  <MemberAvatar profile={member.profile} label={member.label} size={FACE_SIZE} roster={roster} loadImage={loadImage} />
                </View>
              ))}
              {extra > 0 ? (
                <View style={[styles.face, styles.more, { marginLeft: -FACE_OVERLAP, backgroundColor: t.uiBgTertiary, borderColor: t.uiChatSurfaceBackground }]}>
                  <Text style={[TYPE.micro, { color: t.uiTextSecondary }]}>{`+${extra}`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <Text numberOfLines={1} style={[TYPE.section, styles.title, { color: ink }]} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {/* desktop i18n.ts group.memberCount */}
        {members.length > 0 ? <Text style={[TYPE.micro, { color: t.uiTextTertiary }]}>{`${members.length} bots`}</Text> : null}
      </View>

      <View style={styles.trailing}>
        <Button
          size="icon"
          variant="ghost"
          icon={<View style={[styles.stopGlyph, { backgroundColor: ink }]} />}
          accessibilityLabel="Stop"
          onPress={onStop}
          disabled={!stopEnabled}
          style={styles.stopButton}
        />
        <IconButton icon="kebab-vertical" label="Group actions" onPress={onOverflow} color={ink} />
      </View>
    </View>
  );
}

export const RoomHeader = memo(RoomHeaderImpl);

const styles = StyleSheet.create({
  header: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleBlock: { flex: 1, alignItems: 'center', paddingHorizontal: 2, gap: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, maxWidth: '100%' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  face: { width: FACE_SIZE, height: FACE_SIZE, borderRadius: FACE_SIZE * 0.3, borderWidth: 1.5, overflow: 'hidden' },
  more: { alignItems: 'center', justifyContent: 'center' },
  title: { flexShrink: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center' },
  stopButton: { alignSelf: 'center', width: TOUCH, height: TOUCH, paddingHorizontal: 0, borderRadius: ROUND.pill, borderWidth: 0 },
  stopGlyph: { width: 11, height: 11, borderRadius: 2.5 },
});
