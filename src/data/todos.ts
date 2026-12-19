/**
 * Grouping and text rules for a car's maintenance to-do list.
 *
 * `listTodos` returns open items first, then done items, each group in
 * the order they were dragged into. These helpers split that list for the screen and decide when the
 * to-do form can save.
 */
import type { Todo } from './repo';

export interface TodoGroups {
  open: Todo[];
  done: Todo[];
}

/** Split to-dos into open and done, keeping their existing order. */
export function groupTodos(todos: Todo[]): TodoGroups {
  const open: Todo[] = [];
  const done: Todo[] = [];

  for (const todo of todos) {
    if (todo.done) {
      done.push(todo);
    } else {
      open.push(todo);
    }
  }

  return { open, done };
}

/** The number of open ones on a garage card. */
export function todoCount(open: number): string {
  return open === 1 ? '1 to-do' : `${open} to-dos`;
}

/** Header for the collapsed group of ticked items. */
export function doneGroupLabel(doneCount: number): string {
  return `Done (${doneCount})`;
}

export interface TodoTextEvaluation {
  valid: boolean;
  changed: boolean;
  value: string | null;
}

/**
 * Whether a to-do's text can be saved and differs from what is stored. A new
 * to-do passes an empty current text.
 */
export function evaluateTodoText(
  currentText: string | null | undefined,
  input: string
): TodoTextEvaluation {
  const value = input.trim();

  if (value === '') {
    return { valid: false, changed: false, value: null };
  }

  return {
    valid: true,
    changed: value !== (currentText ?? '').trim(),
    value,
  };
}
