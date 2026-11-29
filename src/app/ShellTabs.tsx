/**
 * The three non-chat root tabs. Each screen keeps its own navigation: Files and
 * Review push their drill-ins onto the shared overlay stack, and Settings pushes
 * its sections there, so back and hardware back keep working.
 */

import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import { useOverlay } from './overlay.tsx';
import { lazyScreen } from '../ui/lazy.tsx';
import { openPreview } from '../files/open.tsx';
import type { FilesScreenProps } from '../files/FilesScreen.tsx';
import type { ManagedFileEntry } from '../files/rest.ts';
import type { ReviewScreenProps } from '../review/ReviewScreen.tsx';
import { pushReviewDiff } from '../review/open.tsx';
import { openFilesAt } from '../files/open.tsx';

const FilesScreen = lazyScreen<FilesScreenProps>(() => require('../files/FilesScreen.tsx'));
const ReviewScreen = lazyScreen<ReviewScreenProps>(() => require('../review/ReviewScreen.tsx'));
const SettingsScreen = lazyScreen<{ onBack: () => void; tabRoot?: boolean }>(() => require('../settings/SettingsScreen.tsx'));

export type RootTab = 'review' | 'files' | 'settings';

export function ShellTabs({ tab, onClose }: { tab: RootTab; onClose: () => void }) {
  const overlay = useOverlay();

  // Hardware back returns to Chats only while no drill-in is on top; the
  // overlay provider owns back whenever its stack is non-empty.
  useEffect(() => {
    if (overlay.depth > 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [overlay.depth, onClose]);

  if (tab === 'files') {
    return (
      <FilesScreen
        onClose={onClose}
        onOpenDirectory={(root, path) => openFilesAt(overlay, root, path)}
        onOpenFile={(entry: ManagedFileEntry) =>
          openPreview(overlay, {
            kind: 'file',
            origin: 'files',
            path: entry.path,
            size: entry.size ?? undefined,
            mimeType: entry.mime_type ?? undefined,
          })
        }
      />
    );
  }

  if (tab === 'review') {
    return (
      <ReviewScreen
        onClose={onClose}
        onOpenDiff={(file, target) => pushReviewDiff(overlay, file, target)}
        onOpenFile={(path, cwd) => openPreview(overlay, { kind: 'file', origin: 'link', path, cwd })}
      />
    );
  }

  return <SettingsScreen onBack={onClose} tabRoot />;
}
