/**
 * The Capabilities screen (desktop app/capabilities): the drawer's second nav
 * row. Read-only on the phone - it lists what the active profile has installed,
 * from the endpoints the desktop's page reads: skills (`/api/skills`), tools
 * (`/api/tools/toolsets`) and connectors (`/api/mcp/servers`). Toggling, editing
 * and the skills hub stay on the desktop.
 */

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Alert, AlertAction, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '../components/alert/index.ts';
import { Input } from '../components/input/index.ts';
import { Loader } from '../components/loader/index.ts';
import { Tabs, TabsList, TabsTrigger } from '../components/tabs/index.ts';
import { OverlayScreen } from '../app/overlay.tsx';
import { errorText } from '../gateway/http.ts';
import { RowDivider, SectionCard } from '../ui/beui/primitives.tsx';
import { PAGE_INSET, SPACE, TOUCH, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import {
  categoryFor,
  filterServers,
  filterSkills,
  filterToolsets,
  PROVENANCE_LABEL,
  prettyName,
  serverTarget,
  toolsetLabel,
  visibleToolsetCount,
  type McpServerSummary,
  type SkillInfo,
  type ToolsetInfo,
} from './capabilities.ts';
import { useSettings } from './context.tsx';
import { ActionButton, Pill, SettingsContent } from './primitives.tsx';

type Tab = 'skills' | 'toolsets' | 'connectors';

type ListRowItem =
  | { kind: 'skill'; key: string; skill: SkillInfo }
  | { kind: 'toolset'; key: string; toolset: ToolsetInfo }
  | { kind: 'server'; key: string; server: McpServerSummary };

type Load<T> = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; items: T[] };

/** desktop `skills.*` and `connectorsPage.title` */
const COPY = {
  tabs: { skills: 'Skills', toolsets: 'Tools', connectors: 'Connectors' } satisfies Record<Tab, string>,
  searchSkills: 'Search skills...',
  searchToolsets: 'Search tools...',
  searchConnectors: 'Search connectors...',
  loading: 'Loading capabilities...',
  loadFailed: 'Skills failed to load',
  refresh: 'Refresh skills',
  noSkillsTitle: 'No skills found',
  noSkillsDesc: 'Try a broader search or different category.',
  noToolsetsTitle: 'No toolsets found',
  noToolsetsDesc: 'Try a broader search query.',
  noConnectors: 'No connectors configured.',
  noDescription: 'No description.',
  configured: 'Configured',
  needsKeys: 'Needs keys',
  usageCount: (n: number) => `used ${n}×`,
  nothingMatches: (query: string) => `Nothing matches “${query}”.`,
  readOnly: 'Changes to skills, tools and connectors are made on the desktop.',
};

function useList<T>(path: string, pick: (raw: unknown) => T[], profile: string) {
  const { controller } = useSettings();
  const [state, setState] = useState<Load<T>>({ kind: 'loading' });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: 'loading' });
    controller.api
      .get<unknown>(path, { profile })
      .then((raw) => live && setState({ kind: 'ready', items: pick(raw) }))
      .catch((error: unknown) => live && setState({ kind: 'error', message: errorText(error) }));
    return () => {
      live = false;
    };
  }, [controller, path, profile, nonce]);
  return [state, useCallback(() => setNonce((n) => n + 1), [])] as const;
}

const asArray = <T,>(raw: unknown): T[] => (Array.isArray(raw) ? (raw as T[]) : []);
const pickSkills = (raw: unknown) => asArray<SkillInfo>(raw);
const pickToolsets = (raw: unknown) => asArray<ToolsetInfo>(raw);
const pickServers = (raw: unknown) => asArray<McpServerSummary>((raw as { servers?: unknown } | null)?.servers);

export default function CapabilitiesScreen({ onBack }: { onBack: () => void }) {
  const t = useTokens();
  const { snapshot } = useSettings();
  const [tab, setTab] = useState<Tab>('skills');
  const [query, setQuery] = useState('');
  const [skills, reloadSkills] = useList('/api/skills', pickSkills, snapshot.profile);
  const [toolsets, reloadToolsets] = useList('/api/tools/toolsets', pickToolsets, snapshot.profile);
  const [servers, reloadServers] = useList('/api/mcp/servers', pickServers, snapshot.profile);

  const active = tab === 'skills' ? skills : tab === 'toolsets' ? toolsets : servers;
  const reload = tab === 'skills' ? reloadSkills : tab === 'toolsets' ? reloadToolsets : reloadServers;
  const [pulling, setPulling] = useState(false);
  const onPull = useCallback(() => {
    setPulling(true);
    reload();
    setTimeout(() => setPulling(false), 600);
  }, [reload]);
  const counts: Record<Tab, number | null> = {
    skills: skills.kind === 'ready' ? skills.items.length : null,
    toolsets: toolsets.kind === 'ready' ? visibleToolsetCount(toolsets.items) : null,
    connectors: servers.kind === 'ready' ? servers.items.length : null,
  };

  const rows = useMemo((): ListRowItem[] => {
    if (active.kind !== 'ready') return [];
    if (tab === 'skills') return filterSkills(skills.kind === 'ready' ? skills.items : [], query).map((s) => ({ kind: 'skill', key: `s:${s.name}`, skill: s }));
    if (tab === 'toolsets') return filterToolsets(toolsets.kind === 'ready' ? toolsets.items : [], query).map((s) => ({ kind: 'toolset', key: `t:${s.name}`, toolset: s }));
    return filterServers(servers.kind === 'ready' ? servers.items : [], query).map((s) => ({ kind: 'server', key: `m:${s.name}`, server: s }));
  }, [active.kind, tab, query, skills, toolsets, servers]);

  const placeholder = tab === 'skills' ? COPY.searchSkills : tab === 'toolsets' ? COPY.searchToolsets : COPY.searchConnectors;
  const emptyTitle = tab === 'skills' ? COPY.noSkillsTitle : tab === 'toolsets' ? COPY.noToolsetsTitle : COPY.noConnectors;
  const emptyDescription = query ? COPY.nothingMatches(query) : tab === 'skills' ? COPY.noSkillsDesc : tab === 'toolsets' ? COPY.noToolsetsDesc : '';

  return (
    <OverlayScreen title="Capabilities" onBack={onBack}>
      <View style={styles.chrome}>
        <Tabs value={tab} onValueChange={(next) => setTab(next as Tab)} variant="segment">
          <TabsList>
            {(Object.keys(COPY.tabs) as Tab[]).map((value) => (
              <TabsTrigger key={value} value={value}>
                {counts[value] === null ? COPY.tabs[value] : `${COPY.tabs[value]} · ${counts[value]}`}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          accessibilityLabel={placeholder}
        />
      </View>

      {active.kind === 'loading' ? (
        <View style={styles.center}>
          <Loader size={20} color={t.uiTextTertiary} label={COPY.loading} />
          <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.sm }]}>{COPY.loading}</Text>
        </View>
      ) : active.kind === 'error' ? (
        <View style={styles.center}>
          <Alert variant="destructive" open style={styles.alert}>
            <AlertIcon />
            <AlertContent>
              <AlertTitle>{COPY.loadFailed}</AlertTitle>
              <AlertDescription accessibilityLiveRegion="polite">{active.message}</AlertDescription>
              <AlertAction>
                <ActionButton label={COPY.refresh} icon="sync" variant="secondary" onPress={reload} />
              </AlertAction>
            </AlertContent>
          </Alert>
        </View>
      ) : (
        <SettingsContent refreshing={pulling} onRefresh={onPull}>
          {rows.length ? (
            <>
              <SectionCard>
                {rows.map((row, index) => (
                  <Fragment key={row.key}>
                    {index > 0 ? <RowDivider inset={SPACE.lg} /> : null}
                    {row.kind === 'skill' ? <SkillRow skill={row.skill} /> : row.kind === 'toolset' ? <ToolsetRow toolset={row.toolset} /> : <ServerRow server={row.server} />}
                  </Fragment>
                ))}
              </SectionCard>
              <Text style={[TYPE.micro, styles.footer, { color: t.uiTextQuaternary }]}>{COPY.readOnly}</Text>
            </>
          ) : (
            <View style={styles.center}>
              <Text style={[TYPE.body, { color: t.uiTextPrimary }]}>{emptyTitle}</Text>
              <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.xs, textAlign: 'center' }]}>{emptyDescription}</Text>
            </View>
          )}
        </SettingsContent>
      )}
    </OverlayScreen>
  );
}

function Row({ title, subtitle, badge, description, trailing }: { title: string; subtitle?: string; badge?: string; description?: string; trailing?: React.ReactNode }) {
  const t = useTokens();
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <View style={styles.titleLine}>
          <Text numberOfLines={1} style={[TYPE.row, styles.title, { color: t.uiTextPrimary }]}>
            {title}
          </Text>
          {badge ? <Pill>{badge}</Pill> : null}
        </View>
        {subtitle ? (
          <Text numberOfLines={1} style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: 2 }]}>
            {subtitle}
          </Text>
        ) : null}
        {description ? (
          <Text numberOfLines={2} style={[TYPE.caption, { color: t.uiTextSecondary, marginTop: SPACE.xs }]}>
            {description}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

function SkillRow({ skill }: { skill: SkillInfo }) {
  const provenance = skill.provenance && skill.provenance !== 'bundled' ? PROVENANCE_LABEL[skill.provenance] : undefined;
  const usage = typeof skill.usage === 'number' && skill.usage > 0 ? ` · ${COPY.usageCount(skill.usage)}` : '';
  return (
    <Row
      title={skill.name}
      badge={provenance}
      subtitle={`${prettyName(categoryFor(skill))}${usage}`}
      description={skill.description || COPY.noDescription}
      trailing={skill.enabled ? null : <Pill>Off</Pill>}
    />
  );
}

function ToolsetRow({ toolset }: { toolset: ToolsetInfo }) {
  return (
    <Row
      title={toolsetLabel(toolset)}
      subtitle={toolset.configured ? COPY.configured : COPY.needsKeys}
      description={toolset.description || COPY.noDescription}
      trailing={toolset.enabled ? <Pill tone="success">On</Pill> : <Pill>Off</Pill>}
    />
  );
}

function ServerRow({ server }: { server: McpServerSummary }) {
  const tools = server.tools?.length ?? 0;
  return (
    <Row
      title={server.name}
      subtitle={`${server.transport}${tools ? ` · ${tools} ${tools === 1 ? 'tool' : 'tools'}` : ''}`}
      description={serverTarget(server)}
      trailing={server.enabled ? <Pill tone="success">On</Pill> : <Pill>Off</Pill>}
    />
  );
}

const styles = StyleSheet.create({
  chrome: { paddingHorizontal: PAGE_INSET, paddingTop: SPACE.sm, gap: SPACE.sm },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: PAGE_INSET, paddingVertical: SPACE.xxxl },
  alert: { width: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: TOUCH, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  rowText: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  title: { flexShrink: 1 },
  footer: { textAlign: 'center', paddingVertical: SPACE.lg },
});
