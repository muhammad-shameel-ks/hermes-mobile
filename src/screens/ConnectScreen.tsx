/**
 * The connect screen: one gateway address, validated as it is typed.
 *
 * Type an address -> a pause in typing -> GET /api/status -> a gateway that
 * advertises native_pkce gets the Sign in button. There is no "Check" step.
 * Anything else is an explicit state: not a Hermes gateway, no auth gate, an
 * unsupported flow list, or unreachable. There is no password form, by decision.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, LayoutAnimation, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '../components/alert/index.ts';
import { Button, StatefulButton } from '../components/button/index.ts';
import { Input } from '../components/input/index.ts';
import { Loader } from '../components/loader/index.ts';
import { signIn, type SignInFailure } from '../auth/native-flow.ts';
import { createConnectionId, saveConnection, saveCredentials, type SavedConnection } from '../auth/store.ts';
import type { Credentials } from '../auth/tokens.ts';
import type { GatewayAddress } from '../gateway/address.ts';
import { createAutoProbe, type AutoProbe, type AutoProbeState } from '../gateway/auto-probe.ts';
import { probeGateway, type GatewayProbe, type GatewayStatus } from '../gateway/status.ts';
import { RowDivider, SectionCard } from '../ui/beui/primitives.tsx';
import { PAGE_INSET, SPACE, TYPE } from '../ui/native.ts';
import { MONO, useTokens, type Tokens } from '../ui/tokens.ts';

type Problem = { title: string; detail?: string; hint?: string; retryable: boolean };

type FieldState =
  | { kind: 'empty' }
  | { kind: 'waiting' }
  | { kind: 'checking'; address: GatewayAddress }
  | { kind: 'ready'; address: GatewayAddress; status: GatewayStatus }
  | { kind: 'invalid'; reason: string }
  | { kind: 'problem'; address: GatewayAddress; problem: Problem };

const failureCopy: Record<SignInFailure, string> = {
  'callback-port-busy': 'The redirect port is busy',
  'state-mismatch': 'The gateway answered with a mismatched state',
  'exchange-failed': 'The gateway rejected the authorization code',
  'grant-timeout': 'The browser never returned a code',
  cancelled: 'Sign-in cancelled',
  unreachable: 'The gateway stopped answering',
  unexpected: 'Sign-in failed',
};

function describeProblem(probe: Exclude<GatewayProbe, { kind: 'ok' }>): Problem {
  switch (probe.kind) {
    case 'no-auth-gate':
      return {
        title: 'This gateway has no sign-in gate, so there is nothing to sign in to.',
        detail: `auth_required: false · auth_flows: ${probe.status.authFlows.join(', ') || 'none'}`,
        hint: 'Run the gateway with dashboard auth configured.',
        retryable: true,
      };
    case 'unsupported':
      return {
        title: 'This gateway does not offer native PKCE sign-in.',
        detail: `auth_flows: ${probe.status.authFlows.join(', ') || 'none'}`,
        hint: 'The phone signs in through the browser only; enable a provider that advertises native_pkce.',
        retryable: true,
      };
    case 'not-hermes':
      return {
        title: 'No Hermes gateway answered at this address.',
        detail: probe.detail,
        hint: 'Check the host and port, including the scheme.',
        retryable: false,
      };
    case 'http-error':
      return { title: `The gateway answered ${probe.httpStatus}.`, detail: probe.detail || undefined, retryable: true };
    case 'timeout':
      return { title: 'The gateway did not answer in time.', hint: 'Check that this device can reach it.', retryable: true };
    case 'unreachable':
      return { title: 'Could not reach the gateway.', detail: probe.detail, hint: 'Check the host and port.', retryable: true };
  }
}

function toView(state: AutoProbeState): FieldState {
  switch (state.kind) {
    case 'idle':
      return { kind: 'empty' };
    case 'pending':
      return { kind: 'waiting' };
    case 'invalid':
      return { kind: 'invalid', reason: state.reason };
    case 'probing':
      return { kind: 'checking', address: state.address };
    case 'probed':
      return state.probe.kind === 'ok'
        ? { kind: 'ready', address: state.address, status: state.probe.status }
        : { kind: 'problem', address: state.address, problem: describeProblem(state.probe) };
  }
}

const animateNext = () => LayoutAnimation.configureNext(LayoutAnimation.create(180, 'easeInEaseOut', 'opacity'));

export type ConnectScreenProps = {
  initialAddress: string;
  notice: string | null;
  existing: SavedConnection | null;
  onSignedIn: (connection: SavedConnection, credentials: Credentials, status: GatewayStatus) => void;
};

export default function ConnectScreen({ initialAddress, notice, existing, onSignedIn }: ConnectScreenProps) {
  const t = useTokens();
  const styles = useStyles();
  const [address, setAddress] = useState(initialAddress);
  const [view, setView] = useState<FieldState>({ kind: 'empty' });
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<{ title: string; detail: string } | null>(null);
  const autoRef = useRef<AutoProbe | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const auto = createAutoProbe({
      probe: (baseUrl, signal) => probeGateway(baseUrl, { signal }),
      onChange: (state) => {
        const next = toView(state);
        setView((previous) => {
          if (previous.kind !== next.kind) animateNext();
          return next;
        });
      },
    });
    autoRef.current = auto;
    if (initialAddress.trim() !== '') auto.input(initialAddress, { immediate: true });
    return () => {
      auto.dispose();
      autoRef.current = null;
      abortRef.current?.abort();
    };
    // The screen is re-keyed on initialAddress, so the first value is the only one.
  }, []);

  const onChangeText = (text: string) => {
    setAddress(text);
    if (signError) setSignError(null);
    autoRef.current?.input(text);
  };

  const signInToGateway = async () => {
    if (view.kind !== 'ready' || signing) return;
    const { address: target, status } = view;
    const controller = new AbortController();
    abortRef.current = controller;
    setSignError(null);
    setSigning(true);
    const result = await signIn(target.baseUrl, controller.signal);
    abortRef.current = null;
    setSigning(false);
    if (result.kind === 'failed') {
      if (result.reason !== 'cancelled') {
        animateNext();
        setSignError({ title: failureCopy[result.reason], detail: result.detail });
      }
      return;
    }
    const connection: SavedConnection = {
      id: existing && existing.baseUrl === target.baseUrl ? existing.id : createConnectionId(),
      label: target.label,
      baseUrl: target.baseUrl,
      authMode: 'oauth',
    };
    await saveConnection(connection);
    await saveCredentials(connection.id, result.credentials);
    onSignedIn(connection, result.credentials, status);
  };

  const onSubmit = () => {
    if (view.kind === 'ready') void signInToGateway();
    else autoRef.current?.input(address, { immediate: true });
  };

  const tone = view.kind === 'ready' ? 'good' : view.kind === 'invalid' || view.kind === 'problem' ? 'bad' : 'neutral';

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={[TYPE.display, { color: t.uiTextPrimary }]} accessibilityRole="header">
              Hermes
            </Text>
            <Text style={[TYPE.caption, { color: t.uiTextTertiary }]}>Connect to your gateway to sign in.</Text>
          </View>

          {notice ? (
            <Alert variant="info" open>
              <AlertIcon />
              <AlertContent>
                <AlertDescription>{notice}</AlertDescription>
              </AlertContent>
            </Alert>
          ) : null}

          <Input
            label="Gateway address"
            value={address}
            onChangeText={onChangeText}
            disabled={signing}
            placeholder="192.168.1.20:9119"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            keyboardType="url"
            textContentType="URL"
            returnKeyType={view.kind === 'ready' ? 'go' : 'done'}
            onSubmitEditing={onSubmit}
            error={tone === 'bad'}
            success={view.kind === 'ready'}
            rightIcon={
              view.kind === 'checking' ? (
                <Loader variant="spinner" size={16} color={t.uiTextTertiary} label="Checking gateway" />
              ) : undefined
            }
            accessibilityLabel="Gateway address"
          />

          <StatusLine view={view} />

          {view.kind === 'ready' ? <ReadyCard address={view.address} status={view.status} /> : null}

          {view.kind === 'problem' ? (
            <ProblemCard problem={view.problem} onRetry={() => autoRef.current?.retry()} />
          ) : null}

          {view.kind === 'ready' ? (
            <View style={styles.actions}>
              <StatefulButton
                size="lg"
                style={{ alignSelf: 'stretch' }}
                state={signing ? 'loading' : 'idle'}
                loadingText="Waiting for the browser…"
                disabled={signing}
                onPress={() => void signInToGateway()}
                accessibilityHint="Opens the browser to finish signing in"
              >
                Sign in
              </StatefulButton>

              {signing ? (
                <Button variant="ghost" size="md" style={{ alignSelf: 'center' }} onPress={() => abortRef.current?.abort()}>
                  Cancel
                </Button>
              ) : (
                <Text style={[TYPE.caption, { color: t.uiTextTertiary, textAlign: 'center' }]}>
                  Your browser opens to finish signing in, then returns here.
                </Text>
              )}
            </View>
          ) : null}

          {signError ? (
            <Alert variant="destructive" open>
              <AlertIcon />
              <AlertContent>
                <AlertTitle>{signError.title}</AlertTitle>
                {signError.detail ? <AlertDescription>{signError.detail}</AlertDescription> : null}
              </AlertContent>
            </Alert>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function StatusLine({ view }: { view: FieldState }) {
  const t = useTokens();
  let text: string;
  let color = t.uiTextTertiary;
  switch (view.kind) {
    case 'empty':
    case 'waiting':
      text = 'Host and port. A bare host uses https, or http on a private network.';
      break;
    case 'checking':
      text = `Checking ${view.address.baseUrl}…`;
      break;
    case 'ready':
      text = 'Gateway found. You can sign in.';
      color = t.uiSuccess;
      break;
    case 'invalid':
      text = view.reason;
      color = t.dtDestructive;
      break;
    case 'problem':
      text = `Checked ${view.address.baseUrl}`;
      color = t.dtDestructive;
      break;
  }
  return (
    <Text style={[TYPE.caption, { color, minHeight: 34, paddingHorizontal: SPACE.xs }]} accessibilityLiveRegion="polite" numberOfLines={2}>
      {text}
    </Text>
  );
}

function ReadyCard({ address, status }: { address: GatewayAddress; status: GatewayStatus }) {
  return (
    <SectionCard>
      <Row label="endpoint" value={address.baseUrl} />
      <RowDivider inset={SPACE.lg} />
      <Row label="version" value={status.version ?? 'unknown'} />
      {status.authProviders.length > 0 ? (
        <>
          <RowDivider inset={SPACE.lg} />
          <Row label="provider" value={status.authProviders.join(', ')} />
        </>
      ) : null}
    </SectionCard>
  );
}

function ProblemCard({ problem, onRetry }: { problem: Problem; onRetry: () => void }) {
  return (
    <Alert variant="destructive" open>
      <AlertIcon />
      <AlertContent>
        <AlertTitle>{problem.title}</AlertTitle>
        {problem.detail ? (
          <AlertDescription numberOfLines={3}>
            {problem.detail}
          </AlertDescription>
        ) : null}
        {problem.hint ? <AlertDescription>{problem.hint}</AlertDescription> : null}
        {problem.retryable ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, paddingTop: SPACE.sm }}>
            <Button variant="secondary" size="sm" onPress={onRetry}>
              Try again
            </Button>
          </View>
        ) : null}
      </AlertContent>
    </Alert>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const t = useTokens();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: SPACE.sm,
        minHeight: 44,
        paddingHorizontal: SPACE.lg,
        paddingVertical: SPACE.sm,
      }}
    >
      <Text style={[TYPE.micro, { color: t.uiTextTertiary, fontFamily: MONO }]}>{label}</Text>
      <Text style={[TYPE.caption, { color: t.uiTextPrimary, fontFamily: MONO, flexShrink: 1 }]} selectable>
        {value}
      </Text>
    </View>
  );
}

const makeStyles = (t: Tokens) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: t.uiBgChrome },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: PAGE_INSET, paddingVertical: SPACE.xxxl },
    content: { gap: SPACE.lg, maxWidth: 480, width: '100%', alignSelf: 'center' },
    header: { gap: SPACE.xs, marginBottom: SPACE.xs },
    actions: { gap: SPACE.md, marginTop: SPACE.xs },
  });

function useStyles() {
  const t = useTokens();
  return useMemo(() => makeStyles(t), [t]);
}
