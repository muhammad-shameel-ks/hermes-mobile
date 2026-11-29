/**
 * The dispatch for tool calls that render as their own panel. A card tool the
 * cards below draw gets its card; a call with no dedicated card but a settled
 * result renders its output through beUI's ToolResult, and anything that cannot
 * be shown faithfully - a failed call, a call that was sealed without a result,
 * a file edit with no diff to review - gets the generic row the caller passes,
 * exactly as the desktop falls back to ToolFallback. The desktop's connection,
 * catalog, theme and setup cards are driven by live server requests and
 * desktop-only tools; they stay generic results.
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ToolResult, type ToolResultKind, type ToolResultStatus } from '../../components/tool-result/index.ts';
import { TodoList, type TodoItem as BeuiTodoItem, type TodoItemStatus } from '../../components/todo-list/index.ts';
import { isFileEditTool, buildToolView, toolFailed, type ToolStatus } from '../toolView.ts';
import type { ToolPart } from '../transcript.ts';
import { parseTodos } from '../statusStack.ts';
import { DelegateCard } from './DelegateCard.tsx';
import { DiffView } from './DiffView.tsx';
import { GeneratedImageCard, hasGeneratedImage } from './GeneratedImageCard.tsx';
import { MediaImage } from './MediaImage.tsx';

/** a call sealed without a result (the turn stopped, the completion was lost) is neither pending nor done */
const settledWithoutResult = (tool: ToolPart) => tool.status === 'done' && tool.result === undefined && tool.resultText === undefined;

/** beUI's statuses have no separate warning/notice: a notice is still a result, a warning is a failure */
const RESULT_STATUS: Record<ToolStatus, ToolResultStatus> = {
  running: 'running',
  success: 'success',
  error: 'error',
  warning: 'error',
  notice: 'success',
};

function resultKind(name: string): ToolResultKind {
  if (name === 'terminal' || name === 'execute_code') return 'terminal';
  if (name.startsWith('browser_') || name.startsWith('web_')) return 'request';
  return 'custom';
}

/** The generic surface: a settled, displayable result through beUI's ToolResult. */
function GenericToolCard({ tool }: { tool: ToolPart }): ReactElement {
  const view = buildToolView(tool);
  const stats = view.diffStats;
  const meta = [
    stats && (stats.added > 0 || stats.removed > 0) ? `+${stats.added} −${stats.removed}` : '',
    view.countLabel ?? '',
    view.durationLabel ?? '',
  ].filter(Boolean).join(' · ');

  let body = view.detailPreview;
  if (view.command) body = `${'$ '}${view.command}${body ? `\n\n${body}` : ''}`;
  if (view.error && !body) body = view.error;

  return (
    <ToolResult
      tool={tool.name}
      title={view.title}
      status={RESULT_STATUS[view.status]}
      kind={resultKind(tool.name)}
      meta={meta || undefined}
      defaultOpen
    >
      {view.inlineDiff ? <DiffView diff={view.inlineDiff} /> : view.imageUrl ? <MediaImage src={view.imageUrl} alt="Tool output" /> : body}
    </ToolResult>
  );
}

const TODO_STATUS: Record<string, TodoItemStatus> = {
  pending: 'pending',
  in_progress: 'in-progress',
  completed: 'completed',
  cancelled: 'cancelled',
};

/** A `todo` / `todo_list` result as beUI's checklist; null when the result carries no list */
function todoItems(tool: ToolPart): BeuiTodoItem[] | null {
  const parsed = parseTodos(tool.result);
  if (!parsed || parsed.length === 0) return null;
  return parsed.map((item) => ({
    id: item.id,
    title: item.content,
    status: TODO_STATUS[item.status] ?? 'pending',
  }));
}

function TodoListCard({ tool, items }: { tool: ToolPart; items: BeuiTodoItem[] }): ReactElement {
  const view = buildToolView(tool);
  return (
    <View style={styles.todo}>
      <TodoList items={items} title={view.title} />
    </View>
  );
}

export function ToolCard({ tool, fallback }: { tool: ToolPart; fallback: ReactElement }): ReactElement {
  if (tool.name === 'delegate_task') {
    // a call that failed outright dispatched nothing: only the generic row can explain it
    return toolFailed(tool) || settledWithoutResult(tool) ? fallback : <DelegateCard tool={tool} />;
  }
  if (tool.name === 'image_generate') {
    return settledWithoutResult(tool) || !hasGeneratedImage(tool) ? fallback : <GeneratedImageCard tool={tool} />;
  }
  if (tool.name === 'todo' || tool.name === 'todo_list') {
    if (toolFailed(tool)) return fallback;
    const items = todoItems(tool);
    return items ? <TodoListCard tool={tool} items={items} /> : fallback;
  }
  // a failed call, or one still streaming, keeps the caller's row
  if (tool.status === 'running' || toolFailed(tool) || settledWithoutResult(tool)) return fallback;
  // an edit that landed with no diff to review is a bare, dead row, exactly as the caller hides it
  if (isFileEditTool(tool.name) && !buildToolView(tool).inlineDiff) return fallback;
  return <GenericToolCard tool={tool} />;
}

const styles = StyleSheet.create({
  todo: { width: '100%', marginVertical: 4 },
});
