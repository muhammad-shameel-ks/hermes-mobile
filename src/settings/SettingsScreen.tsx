/**
 * The Settings overlay: the desktop's in-place sub-nav becomes screen-to-screen
 * drill-down in the reference's grouped native layout. The root lists the
 * registry's sections inside grouped cards; a row pushes that section's screen,
 * and back pops to this list. Search narrows the rows by title detail and the
 * filter chooses which groups show.
 */

import { Fragment, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/button/index.ts';
import { Input } from '../components/input/index.ts';
import { OverlayScreen, useOverlay } from '../app/overlay.tsx';
import { IconButton, NativeRow, RowDivider, SectionCard, SectionHeader, useBeuiColors } from '../ui/beui/primitives.tsx';
import { PAGE_INSET, SPACE, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import { pushCapabilities, sectionRoute } from './open.tsx';
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, type SettingsGroup, type SettingsSectionEntry } from './sections.ts';

export { openSettingsSection, SETTINGS_OVERLAY_KEY } from './open.tsx';

export default function SettingsScreen({ onBack, tabRoot = false }: { onBack: () => void; tabRoot?: boolean }) {
  const t = useTokens();
  const insets = useSafeAreaInsets();
  const overlay = useOverlay();
  const colors = useBeuiColors();
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<ReadonlySet<SettingsGroup>>(() => new Set<SettingsGroup>());

  const rows = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return SETTINGS_SECTIONS.filter((section) => {
      if (only.size > 0 && !only.has(section.group)) return false;
      if (!needle) return true;
      return `${section.title} ${section.detail ?? ''}`.toLocaleLowerCase().includes(needle);
    });
  }, [only, query]);

  const groups = SETTINGS_GROUPS.map((group) => ({ group, rows: rows.filter((section) => section.group === group) })).filter(
    (entry) => entry.rows.length > 0,
  );

  const open = (section: SettingsSectionEntry) => {
    if (section.standalone) {
      pushCapabilities(overlay);
      return;
    }
    overlay.push(...sectionRoute(section));
  };

  const toggleGroup = (group: SettingsGroup) => {
    setOnly((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  return (
    <OverlayScreen
      title="Settings"
      onBack={onBack}
      largeTitle
      back={!tabRoot}
      trailing={
        <>
          <IconButton
            icon={searchOpen ? 'close' : 'search'}
            label={searchOpen ? 'Close settings search' : 'Search settings'}
            onPress={() => {
              setSearchOpen((openState) => !openState);
              if (searchOpen) setQuery('');
            }}
            color={searchOpen ? (colors.primary ?? t.uiAccent) : t.uiTextPrimary}
          />
          <IconButton
            icon="filter"
            label={filterOpen ? 'Hide settings filters' : 'Filter settings groups'}
            onPress={() => setFilterOpen((openState) => !openState)}
            color={filterOpen || only.size > 0 ? (colors.primary ?? t.uiAccent) : t.uiTextPrimary}
          />
        </>
      }
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingHorizontal: PAGE_INSET, paddingTop: SPACE.sm, paddingBottom: Math.max(insets.bottom, SPACE.md) + SPACE.xxxl }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {searchOpen ? (
          <View style={styles.search}>
            <Input
              value={query}
              onChangeText={setQuery}
              placeholder="Search settings"
              accessibilityLabel="Search settings"
              autoFocus
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
            />
          </View>
        ) : null}
        {filterOpen ? (
          <View style={styles.filters} accessibilityRole="toolbar">
            {SETTINGS_GROUPS.map((group) => {
              const active = only.has(group);
              return (
                <Button key={group} size="sm" variant={active ? 'primary' : 'outline'} onPress={() => toggleGroup(group)}>
                  {group}
                </Button>
              );
            })}
          </View>
        ) : null}
        {groups.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[TYPE.body, { color: t.uiTextPrimary }]}>No settings match</Text>
            <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.xs, textAlign: 'center' }]}>
              Try another search or choose a different group.
            </Text>
          </View>
        ) : (
          groups.map(({ group, rows: groupRows }) => (
            <View key={group} style={styles.group}>
              <SectionHeader>{group}</SectionHeader>
              <SectionCard>
                {groupRows.map((section, index) => (
                  <Fragment key={section.key}>
                    {index > 0 ? <RowDivider /> : null}
                    <NativeRow icon={section.icon} title={section.title} description={section.detail} onPress={() => open(section)} />
                  </Fragment>
                ))}
              </SectionCard>
            </View>
          ))
        )}
      </ScrollView>
    </OverlayScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { marginBottom: SPACE.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.md },
  group: { marginBottom: SPACE.lg },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: SPACE.xxxl, paddingHorizontal: SPACE.xxl },
});
