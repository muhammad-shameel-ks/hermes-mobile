/**
 * A unified diff through beUI's File Diff: the new and old line numbers in a
 * fixed gutter, a tinted row with an accent edge for each add or remove, and
 * unchanged stretches folded with a tap. Colour only, no highlighting. The
 * diff scrolls sideways as a whole so tints span the widest line, and
 * vertically within whatever height the screen gives it.
 */

import { useMemo, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { FileDiff, type FileDiffLine } from '../components/file-diff/index.ts';
import { displayLine } from '../files/text.ts';
import type { DiffLine } from './diff.ts';

const toLines = (rows: readonly DiffLine[]): FileDiffLine[] =>
  rows.map((row, index) => ({
    id: String(index),
    type: row.kind === 'add' ? 'added' : row.kind === 'remove' ? 'removed' : 'context',
    oldLine: row.oldNo,
    newLine: row.newNo,
    content: displayLine(row.text),
  }));

export function DiffView({ rows, file = 'Diff' }: { rows: readonly DiffLine[]; file?: string }): ReactElement {
  const [height, setHeight] = useState(0);
  const lines = useMemo(() => toLines(rows), [rows]);

  return (
    <View style={styles.fill} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <FileDiff
        file={file}
        lines={lines}
        status="complete"
        language="text"
        maxHeight={height > 0 ? Math.max(120, height - 48) : 600}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
