import assert from 'node:assert/strict';
import { test } from 'node:test';

import { citationsFromParts, citationsFromTool } from '../src/chat/citations.ts';
import type { ToolPart } from '../src/chat/transcript.ts';

function tool(name: string, result: string): ToolPart {
  return { kind: 'tool', id: `${name}-1`, name, context: '', args: {}, status: 'done', result };
}

test('collects titled web results and their domains', () => {
  const citations = citationsFromTool(
    tool(
      'web_search',
      JSON.stringify({
        results: [
          { title: 'React Native docs', url: 'https://reactnative.dev/docs/getting-started' },
          { title: 'Uniwind', url: 'https://docs.uniwind.dev/' },
        ],
      }),
    ),
  );
  assert.deepEqual(
    citations.map((item) => [item.title, item.domain]),
    [
      ['React Native docs', 'reactnative.dev'],
      ['Uniwind', 'docs.uniwind.dev'],
    ],
  );
});

test('deduplicates a URL and ignores non-web tools', () => {
  const result = JSON.stringify({ url: 'https://example.com/a', nested: { link: 'https://example.com/a' } });
  assert.equal(citationsFromTool(tool('web_extract', result)).length, 1);
  assert.equal(citationsFromTool(tool('terminal', result)).length, 0);
});

test('combines a message parts in order and stops at the cap', () => {
  const result = JSON.stringify({ results: Array.from({ length: 12 }, (_, i) => ({ url: `https://example.com/${i}` })) });
  const parts = [tool('web_search', result), tool('web_extract', JSON.stringify({ url: 'https://second.example/page' }))];
  const citations = citationsFromParts(parts);
  assert.equal(citations.length, 8);
  assert.equal(citations[0]?.url, 'https://example.com/0');
});
