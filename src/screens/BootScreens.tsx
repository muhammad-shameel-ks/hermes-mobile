/**
 * The phone's boot screens (issue "App shell and navigation on a phone": install,
 * onboarding, connecting, boot-failure and re-authentication become distinct
 * screens), ported from the desktop's gateway-connecting-overlay.tsx and
 * boot-failure-overlay.tsx.
 *
 * - connecting: the decoded "CONNECTING" word on the chat surface
 * - unreachable: the failure card - one classified sentence, raw text behind
 *   "Details", Gateway settings and Retry
 * - reauth / signed-out: the failure card's remote-sign-in variant with a
 *   "Sign in again" that runs the native PKCE flow for the saved gateway
 *
 * First-run onboarding stays the connect screen.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { SIGN_IN_FAILURE_COPY } from '../app/boot-state.ts';
import { signIn } from '../auth/native-flow.ts';
import { saveCredentials, type SavedConnection } from '../auth/store.ts';
import type { Credentials } from '../auth/tokens.ts';
import { Alert, AlertContent, AlertDescription, AlertIcon } from '../components/alert/index.ts';
import { Button, StatefulButton, type ButtonIconProps } from '../components/button/index.ts';
import { Loader } from '../components/loader/index.ts';
import { TextScramble } from '../components/text-animation/index.ts';
import { SectionCard } from '../ui/beui/primitives.tsx';
import { Codicon, type CodiconName } from '../ui/Codicon.tsx';
import { SPACE, TYPE } from '../ui/native.ts';
import { MONO, MONO_MEDIUM, useTokens } from '../ui/tokens.ts';

/** desktop `en_boot` `boot.failure` / `boot.errors`, adapted where the desktop names a local backend */
export const BOOT_COPY = {
  connecting: 'CONNECTING',
  title: "Hermes couldn't start",
  description: "The gateway didn't answer. Try one of the recovery steps below. Nothing here deletes your chats or settings.",
  details: 'Details',
  retry: 'Retry',
  gatewaySettings: 'Gateway settings',
  remoteFailureHint: 'Check the gateway URL and sign-in under Gateway settings.',
  remoteTitle: 'Remote gateway sign-in required',
  remoteDescription: 'Your remote gateway session has expired. Sign in again to reconnect. Nothing here deletes your chats or settings.',
  signInAgain: 'Sign in again',
  cancel: 'Cancel',
  signedOutTitle: 'Signed out',
  signedOutDescription: (label: string) => `Sign in again to reconnect to ${label}. Your chats and settings are safe.`,
  signedOutHint: 'Signing out only forgets this phone’s tokens; the gateway keeps its token until it lapses.',
};

// ─── connecting ──────────────────────────────────────────────────────────────

/**
 * The app's one blocking screen, and only for the credential read: a saved gateway's credentials are
 * restored without touching the network, so this is gone in a frame or two. Everything after it - the
 * socket dial, a reconnect, a gateway that is down - is the chat's inline banner, not a screen.
 */
export function ConnectingScreen() {
  const t = useTokens();
  return (
    <View style={[styles.fill, styles.center, { backgroundColor: t.uiChatSurfaceBackground }]} accessibilityViewIsModal>
      <View style={styles.connecting}>
        <Loader variant="dots" size={18} color={t.uiAccent} label={BOOT_COPY.connecting} />
        {/* `--theme-primary` on the desktop; the accent is the same hue in the shipped skin */}
        <TextScramble
          text={BOOT_COPY.connecting}
          accessibilityLabel={BOOT_COPY.connecting}
          style={{ color: t.uiAccent, fontFamily: MONO_MEDIUM, fontSize: 10.24, lineHeight: 14, letterSpacing: 4.096, textTransform: 'uppercase' }}
        />
      </View>
    </View>
  );
}

// ─── failure card ────────────────────────────────────────────────────────────

export type FailureAction = { key: string; label: string; onPress: () => void; variant?: 'default' | 'secondary' | 'ghost' | 'destructive'; icon?: CodiconName; busy?: boolean };

function FailureActionButton({ action, disabled }: { action: FailureAction; disabled: boolean }) {
  const t = useTokens();
  const variant = action.variant === 'secondary' || action.variant === 'ghost' ? action.variant : 'primary';
  const fill = action.variant === 'destructive' ? { backgroundColor: t.dtDestructive, borderColor: t.dtDestructive } : undefined;
  const icon = action.icon;
  const startIcon = icon
    ? (props: ButtonIconProps) => (
        <Codicon name={icon} size={props.size} color={typeof props.color === 'string' ? props.color : t.uiTextPrimary} />
      )
    : undefined;
  if (action.busy) {
    return (
      <StatefulButton variant={variant} size="md" state="loading" loadingText={action.label} disabled={disabled} onPress={action.onPress} style={fill}>
        {action.label}
      </StatefulButton>
    );
  }
  return (
    <Button variant={variant} size="md" disabled={disabled} onPress={action.onPress} style={fill} startIcon={startIcon}>
      {action.label}
    </Button>
  );
}

export function FailureCard({
  icon = 'warning',
  title,
  description,
  headline,
  rawDetail,
  actions,
  hint,
  footer,
}: {
  icon?: CodiconName;
  title: string;
  description: string;
  /** the one classified sentence in the red box */
  headline?: string | null;
  rawDetail?: string | null;
  actions: FailureAction[];
  hint?: string;
  footer?: ReactNode;
}) {
  const t = useTokens();
  const [showDetails, setShowDetails] = useState(false);
  const busy = actions.some((action) => action.busy);
  return (
    <ScrollView style={styles.flex} contentContainerStyle={[styles.center, styles.cardScroll]} keyboardShouldPersistTaps="handled">
      <SectionCard style={styles.card}>
        <View style={styles.cardHead}>
          <Codicon name={icon} size={22} color={t.dtDestructive} style={styles.cardIcon} />
          <View style={styles.cardHeadText}>
            <Text accessibilityRole="header" style={[TYPE.title, { color: t.uiTextPrimary }]}>
              {title}
            </Text>
            <Text style={[TYPE.caption, { color: t.uiTextTertiary, marginTop: SPACE.xs }]}>{description}</Text>
          </View>
        </View>
        <View style={styles.cardBody}>
          {headline ? (
            <Alert variant="destructive" open>
              <AlertIcon />
              <AlertContent>
                <AlertDescription style={{ color: t.dtDestructive }}>{headline}</AlertDescription>
                {rawDetail ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      accessibilityState={{ expanded: showDetails }}
                      onPress={() => setShowDetails((value) => !value)}
                      style={styles.detailsToggle}
                    >
                      {`${showDetails ? '▾' : '▸'} ${BOOT_COPY.details}`}
                    </Button>
                    {showDetails ? (
                      <ScrollView style={styles.rawBox} nestedScrollEnabled>
                        <Text selectable style={[TYPE.caption, { color: t.uiTextTertiary, fontFamily: MONO }]}>
                          {rawDetail}
                        </Text>
                      </ScrollView>
                    ) : null}
                  </>
                ) : null}
              </AlertContent>
            </Alert>
          ) : null}
          <View style={styles.actions}>
            {actions.map((action) => (
              <FailureActionButton key={action.key} action={action} disabled={busy && !action.busy} />
            ))}
          </View>
          {hint ? <Text style={[TYPE.caption, { color: t.uiTextTertiary }]}>{hint}</Text> : null}
          {footer}
        </View>
      </SectionCard>
    </ScrollView>
  );
}

// ─── unreachable ─────────────────────────────────────────────────────────────

export function UnreachableScreen({
  headline,
  detail,
  onRetry,
  onGatewaySettings,
}: {
  headline: string;
  detail: string | null;
  onRetry: () => void;
  onGatewaySettings: () => void;
}) {
  const t = useTokens();
  const [retrying, setRetrying] = useState(false);
  return (
    <View style={[styles.flex, { backgroundColor: t.uiChatSurfaceBackground }]}>
      <FailureCard
        icon="debug-disconnect"
        title={BOOT_COPY.title}
        description={BOOT_COPY.description}
        headline={headline}
        rawDetail={detail}
        hint={BOOT_COPY.remoteFailureHint}
        actions={[
          { key: 'settings', label: BOOT_COPY.gatewaySettings, onPress: onGatewaySettings },
          {
            key: 'retry',
            label: BOOT_COPY.retry,
            icon: 'sync',
            variant: 'secondary',
            busy: retrying,
            onPress: () => {
              setRetrying(true);
              onRetry();
            },
          },
        ]}
      />
    </View>
  );
}

// ─── sign in again ───────────────────────────────────────────────────────────

/** Re-authentication (the gateway refused the session) or signed out (the person left, or the phone holds no credential). */
export function SignInAgainScreen({
  variant,
  connection,
  reason,
  onSignedIn,
  onGatewaySettings,
}: {
  variant: 'reauth' | 'signed-out';
  connection: SavedConnection;
  reason?: string;
  onSignedIn: (credentials: Credentials) => void;
  onGatewaySettings: () => void;
}) {
  const t = useTokens();
  const [signing, setSigning] = useState(false);
  const [failure, setFailure] = useState<{ headline: string; detail: string | null } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = async () => {
    if (signing) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setFailure(null);
    setSigning(true);
    const result = await signIn(connection.baseUrl, controller.signal);
    abortRef.current = null;
    if (result.kind === 'failed') {
      setSigning(false);
      if (result.reason !== 'cancelled') setFailure({ headline: SIGN_IN_FAILURE_COPY[result.reason], detail: result.detail || null });
      return;
    }
    await saveCredentials(connection.id, result.credentials);
    onSignedIn(result.credentials);
  };

  const reauth = variant === 'reauth';
  return (
    <View style={[styles.flex, { backgroundColor: t.uiChatSurfaceBackground }]}>
      <FailureCard
        icon={reauth ? 'warning' : 'log-in'}
        title={reauth ? BOOT_COPY.remoteTitle : BOOT_COPY.signedOutTitle}
        description={reauth ? BOOT_COPY.remoteDescription : BOOT_COPY.signedOutDescription(connection.label)}
        headline={failure?.headline ?? (reauth ? reason : null)}
        rawDetail={failure?.detail ?? null}
        hint={reauth ? undefined : BOOT_COPY.signedOutHint}
        actions={[
          { key: 'signin', label: BOOT_COPY.signInAgain, icon: 'log-in', busy: signing, onPress: () => void start() },
          signing
            ? { key: 'cancel', label: BOOT_COPY.cancel, variant: 'ghost', onPress: () => abortRef.current?.abort() }
            : { key: 'settings', label: BOOT_COPY.gatewaySettings, variant: 'secondary', onPress: onGatewaySettings },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  connecting: { alignItems: 'center', gap: SPACE.md },
  cardScroll: { flexGrow: 1, padding: SPACE.xxl },
  card: { width: '100%', maxWidth: 640 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: SPACE.md },
  cardIcon: { marginTop: SPACE.xs },
  cardHeadText: { flex: 1, minWidth: 0 },
  cardBody: { gap: SPACE.lg, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg },
  detailsToggle: { alignSelf: 'flex-start', marginTop: SPACE.sm },
  rawBox: { marginTop: SPACE.xs, maxHeight: 128 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
});
