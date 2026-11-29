/**
 * The sources behind a reply: URLs the run's web tools returned, turned into
 * beUI citation items for `StreamingResponse`. Only web tools are scanned, and
 * each tool's citations are cached by the part identity so a streamed text
 * delta does not re-walk the same result.
 */

import type { CitationItem } from '../components/citations/index.ts';
import { isRecord } from './json.ts';
import type { Message, ToolPart } from './transcript.ts';
import { toolResultRecord } from './toolView.ts';

const WEB_TOOLS: Record<string, true> = { web_search: true, web_extract: true, browser_navigate: true };
const MAX_SOURCES = 8;
const EMPTY: CitationItem[] = [];

const cache = new WeakMap<ToolPart, CitationItem[]>();

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return undefined;
  }
}

function labelOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text ? text.slice(0, 80) : undefined;
}

function walk(value: unknown, out: CitationItem[], depth: number): void {
  if (depth > 4 || out.length >= MAX_SOURCES) return;
  if (Array.isArray(value)) {
    for (const entry of value.slice(0, 50)) walk(entry, out, depth + 1);
    return;
  }
  if (!isRecord(value)) return;
  const url = labelOf(value.url) ?? labelOf(value.link) ?? labelOf(value.href);
  if (url && /^https?:\/\//i.test(url) && !out.some((item) => item.url === url)) {
    const domain = hostOf(url);
    out.push({
      id: `source:${out.length}:${url}`,
      title: labelOf(value.title) ?? labelOf(value.name) ?? labelOf(value.snippet) ?? domain ?? 'Source',
      domain,
      url,
    });
    if (out.length >= MAX_SOURCES) return;
  }
  for (const nested of Object.values(value)) walk(nested, out, depth + 1);
}

/** the citation items one completed web tool contributed; empty for every other tool */
export function citationsFromTool(tool: ToolPart): CitationItem[] {
  if (!WEB_TOOLS[tool.name]) return EMPTY;
  const hit = cache.get(tool);
  if (hit) return hit;
  const out: CitationItem[] = [];
  walk(toolResultRecord(tool), out, 0);
  // a URL the call itself named, such as browser_navigate's target
  walk(tool.args, out, 0);
  const citations = out.length > 0 ? out : EMPTY;
  cache.set(tool, citations);
  return citations;
}

/** all sources a message's web tools returned, in part order */
export function citationsFromParts(parts: readonly Message['parts'][number][]): CitationItem[] {
  let out: CitationItem[] | null = null;
  for (const part of parts) {
    if (part.kind !== 'tool') continue;
    const citations = citationsFromTool(part);
    if (citations.length === 0) continue;
    out ??= [];
    for (const item of citations) {
      if (!out.some((existing) => existing.url === item.url)) out.push(item);
      if (out.length >= MAX_SOURCES) return out;
    }
  }
  return out ?? EMPTY;
}
