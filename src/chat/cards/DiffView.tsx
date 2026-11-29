/**
 * A read-only unified diff through beUI's File Diff: a file header with the
 * live +/- counts, fixed line-number gutters and tinted rows, unchanged runs
 * folded with a tap, long lines scrolling sideways, and the whole change
 * scrolling vertically past the fold height. Colour only - the phone has no
 * highlighter, so lines render as plain text.
 */

import { memo, useMemo } from 'react';

import { FileDiff, type FileDiffLine } from '../../components/file-diff/index.ts';
import { displayLine } from '../../files/text.ts';
import { inlineDiffRows } from '../../review/diff.ts';

const GIT_FILE = /^diff --git a\/(.+?) b\//m;
const NEW_FILE = /^\+\+\+ b\/(.+?)(?:\t|$)/m;
const OLD_FILE = /^--- a\/(.+?)(?:\t|$)/m;

/** the path a git or unified header names, else a neutral label */
function diffFile(diff: string): string {
  const match = GIT_FILE.exec(diff) ?? NEW_FILE.exec(diff) ?? OLD_FILE.exec(diff);
  return match?.[1]?.trim() || 'Diff';
}

const toLines = (diff: string): FileDiffLine[] =>
  inlineDiffRows(diff).map((row, index) => ({
    id: String(index),
    type: row.kind === 'add' ? 'added' : row.kind === 'remove' ? 'removed' : 'context',
    oldLine: row.oldNo,
    newLine: row.newNo,
    content: displayLine(row.text),
  }));

function DiffViewImpl({ diff }: { diff: string }) {
  const lines = useMemo(() => toLines(diff), [diff]);
  const file = useMemo(() => diffFile(diff), [diff]);

  return <FileDiff file={file} lines={lines} status="complete" language="text" maxHeight={240} />;
}

export const DiffView = memo(DiffViewImpl);
