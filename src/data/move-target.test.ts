/**
 * @jest-environment node
 */
import { moveTarget } from './move-target';

describe('moveTarget', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('returns the car after the moved one when moving down', () => {
    expect(moveTarget(ids, 0, 3)).toBe('d');
    expect(moveTarget(ids, 0, 1)).toBe('b');
  });

  it('returns the car after the moved one when moving up', () => {
    expect(moveTarget(ids, 3, 1)).toBe('b');
    expect(moveTarget(ids, 2, 0)).toBe('a');
  });

  it('returns null when moving to the end', () => {
    expect(moveTarget(ids, 0, ids.length)).toBeNull();
    expect(moveTarget(ids, 3, ids.length)).toBeNull();
  });

  it('returns the next car for a move that does not change the order', () => {
    expect(moveTarget(ids, 1, 0)).toBe('a');
    expect(moveTarget(ids, 1, 1)).toBe('c');
    expect(moveTarget(ids, 1, 2)).toBe('c');
  });

  it('returns null for an invalid source index or single-car list', () => {
    expect(moveTarget(ids, -1, 0)).toBeNull();
    expect(moveTarget(ids, 4, 0)).toBeNull();
    expect(moveTarget(['a'], 0, 1)).toBeNull();
  });
});
