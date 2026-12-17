/**
 * @jest-environment node
 */
import type { Todo } from './repo';
import { doneGroupLabel, evaluateTodoText, groupTodos } from './todos';

function todo(id: string, text: string, done: boolean): Todo {
  return {
    id,
    car_id: 'car-1',
    text,
    done,
    position: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    done_at: done ? '2026-01-02T00:00:00.000Z' : null,
    deleted_at: null,
  };
}

describe('todo groups', () => {
  it('splits open and done items, keeping their order', () => {
    const a = todo('a', 'Clean diff', false);
    const b = todo('b', 'Check bearings', true);
    const c = todo('c', 'Replace pinion', false);
    const d = todo('d', 'Glue tires', true);

    const groups = groupTodos([a, c, b, d]);

    expect(groups.open).toEqual([a, c]);
    expect(groups.done).toEqual([b, d]);
  });

  it('handles an empty list and one-sided lists', () => {
    expect(groupTodos([])).toEqual({ open: [], done: [] });

    const open = todo('a', 'Clean diff', false);
    expect(groupTodos([open])).toEqual({ open: [open], done: [] });

    const done = todo('b', 'Check bearings', true);
    expect(groupTodos([done])).toEqual({ open: [], done: [done] });
  });

  it('labels the done group with its count', () => {
    expect(doneGroupLabel(0)).toBe('Done (0)');
    expect(doneGroupLabel(1)).toBe('Done (1)');
    expect(doneGroupLabel(12)).toBe('Done (12)');
  });
});

describe('todo text evaluation', () => {
  it('rejects empty and whitespace-only text for a new to-do', () => {
    expect(evaluateTodoText('', '')).toEqual({ valid: false, changed: false, value: null });
    expect(evaluateTodoText('', '   ')).toEqual({ valid: false, changed: false, value: null });
  });

  it('accepts trimmed new text', () => {
    expect(evaluateTodoText('', '  Clean diff  ')).toEqual({
      valid: true,
      changed: true,
      value: 'Clean diff',
    });
  });

  it('disables saving when the trimmed text is unchanged', () => {
    expect(evaluateTodoText('Clean diff', 'Clean diff')).toEqual({
      valid: true,
      changed: false,
      value: 'Clean diff',
    });
    expect(evaluateTodoText('Clean diff', '  Clean diff  ')).toEqual({
      valid: true,
      changed: false,
      value: 'Clean diff',
    });
  });

  it('accepts changed text', () => {
    expect(evaluateTodoText('Clean diff', 'Clean and oil diff')).toEqual({
      valid: true,
      changed: true,
      value: 'Clean and oil diff',
    });
  });
});
