/**
 * The Context Meter's pure half: the numbers the gateway's `/context` text
 * carries, with no assumptions beyond a percentage and an optional used/total
 * pair. Kept apart from the component so the parser is testable in Node.
 */

export type ContextUsage = {
  used: number | null;
  total: number | null;
  percent: number;
};

/** Pull a percentage and a used/total pair out of the command's text, whichever form it used. */
export function parseContextUsage(text: string): ContextUsage | null {
  const percentMatch = /(\d+(?:\.\d+)?)\s*%/.exec(text);
  const pair =
    /([\d,]+)\s*(?:tokens?)?\s*(?:\/|of)\s*([\d,]+)\s*(?:tokens?)?/i.exec(text) ??
    /used[^\d]*([\d,]+)[^\d]+(?:of|\/)[^\d]*([\d,]+)/i.exec(text);
  const used = pair ? Number(pair[1].replace(/,/g, '')) : null;
  const total = pair ? Number(pair[2].replace(/,/g, '')) : null;
  const percent = percentMatch
    ? Number(percentMatch[1])
    : used !== null && total !== null && total > 0
      ? (used / total) * 100
      : null;
  if (percent === null) return null;
  return { used, total, percent: Math.max(0, Math.min(100, percent)) };
}
