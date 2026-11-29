/**
 * Settings → About (desktop app/settings/about-settings.tsx and
 * components/version-details.tsx): the app's version, and the build identity the
 * phone stamps in every gate receipt - the vendored Hermes commit, the gateway
 * contract hash and the live server's version, read from `/api/status`. The
 * update card checks GitHub releases instead of the desktop's updater; uninstall
 * has no phone counterpart.
 */

import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import app from '../../app.json';
import manifest from '../../vendor/hermes-shared/MANIFEST.json';
import { probeGateway } from '../gateway/status.ts';
import UpdatesSection from '../updates/UpdatesSection.tsx';
import { SPACE, TYPE } from '../ui/native.ts';
import { useTokens } from '../ui/tokens.ts';
import { aboutRows, buildIdentity, REPO_COMMIT_URL, shortVersion } from './about.ts';
import { useSettings } from './context.tsx';
import { DetailRow, SettingsContent, SettingsSection } from './primitives.tsx';

/** desktop `updates.appName` / `updates.version` */
const APP_NAME = 'Hermes';

export default function AboutSection() {
  const t = useTokens();
  const { connection } = useSettings();
  const [serverVersion, setServerVersion] = useState<string | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    void probeGateway(connection.baseUrl, { signal: abort.signal }).then((probe) => {
      if ('status' in probe && probe.status.version) setServerVersion(probe.status.version);
    });
    return () => abort.abort();
  }, [connection.baseUrl]);

  const identity = buildIdentity(app.expo.version, manifest, serverVersion);
  const rows = aboutRows(identity);
  const build = identity.commit ? identity.commit.slice(0, 7) : 'dev';

  return (
    <SettingsContent>
      <View style={styles.hero}>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.uiTextPrimary }]}>
          {APP_NAME}
        </Text>
        <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.xs }]}>
          {`Version ${shortVersion(identity.appVersion)}`}
        </Text>
      </View>
      <SettingsSection title="Version details">
        {rows.map((row) => (
          <DetailRow
            key={row.label}
            {...row}
            onPress={row.label === 'Hermes commit' && identity.commit ? () => void Linking.openURL(`${REPO_COMMIT_URL}${identity.commit}`) : undefined}
          />
        ))}
      </SettingsSection>
      <UpdatesSection />
      <Text style={[TYPE.caption, styles.footer, { color: t.uiTextTertiary }]}>{`${APP_NAME} · Version ${shortVersion(identity.appVersion)} · Build ${build}`}</Text>
    </SettingsContent>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingTop: SPACE.xxl, paddingBottom: SPACE.lg },
  footer: { textAlign: 'center', marginTop: SPACE.xxl },
});
