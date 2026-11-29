/**
 * A GitHub-style alert (`> [!NOTE]`, tip, important, warning, caution) as beUI's
 * Alert surface: the library owns the icon, tone and folding animation; this
 * file only reads the marker and strips it from the body.
 */

import { Children, cloneElement, isValidElement, type ReactNode } from 'react';

import { Alert, AlertContent, AlertDescription, AlertIcon, AlertTitle } from '../../components/alert/index.ts';
import { ALERT_LABEL, ALERT_MARKER_RE, alertTypeOf, type AlertType } from '../alert.ts';

function firstText(node: ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    for (const child of node) {
      const text = firstText(child);
      if (text.trim()) return text;
    }
    return '';
  }
  if (isValidElement<{ children?: ReactNode }>(node)) return firstText(node.props.children);
  return '';
}

function stripMarker(node: ReactNode, state: { done: boolean }): ReactNode {
  if (state.done) return node;
  if (typeof node === 'string') {
    const replaced = node.replace(ALERT_MARKER_RE, '');
    if (replaced !== node) state.done = true;
    return replaced;
  }
  if (Array.isArray(node)) return node.map((child) => stripMarker(child, state));
  if (isValidElement<{ children?: ReactNode }>(node)) {
    const { children } = node.props;
    if (children == null) return node;
    return cloneElement(node, undefined, ...Children.toArray(stripMarker(children, state)));
  }
  return node;
}

/** the alert a blockquote's rendered children spell out, with the marker removed from the body; null for a plain quote */
export function extractAlert(children: ReactNode): { type: AlertType; body: ReactNode } | null {
  const type = alertTypeOf(firstText(children));
  return type ? { type, body: stripMarker(children, { done: false }) } : null;
}

const VARIANT: Record<AlertType, 'default' | 'info' | 'success' | 'warning' | 'destructive'> = {
  caution: 'destructive',
  important: 'default',
  note: 'info',
  tip: 'success',
  warning: 'warning',
};

export function AlertBlock({ type, children }: { type: AlertType; children: ReactNode }) {
  return (
    <Alert variant={VARIANT[type]} defaultOpen className="my-2 rounded-3xl border border-border">
      <AlertIcon />
      <AlertContent>
        <AlertTitle>{ALERT_LABEL[type]}</AlertTitle>
        <AlertDescription>{children}</AlertDescription>
      </AlertContent>
    </Alert>
  );
}
