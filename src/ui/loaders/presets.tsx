/**
 * The desktop's two stock loader placements: components/page-loader.tsx
 * (`size-10`, primary at 70%) for a screen waiting on its first data, and the
 * thread's CenteredThreadSpinner (`size-12`, midground at 70%) for a session
 * loading. Both use the beUI Loader's spinner at the desktop's sizes.
 */

import { View } from 'react-native';

import { Loader } from '../../components/loader/index.ts';
import { mixPct } from '../color.ts';
import { useTokens } from '../tokens.ts';

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  const t = useTokens();
  return <Loader size={40} color={mixPct(t.dtPrimary, 0.7, 'transparent')} label={label} style={{ alignSelf: 'auto' }} />;
}

export function ThreadLoader({ label = 'Loading session' }: { label?: string }) {
  const t = useTokens();
  return (
    <View pointerEvents="none">
      <Loader size={48} color={mixPct(t.uiAccent, 0.7, 'transparent')} label={label} style={{ alignSelf: 'auto' }} />
    </View>
  );
}
