/**
 * @jest-environment node
 */
import { filterCars, moveTarget } from './garage-search';
import type { CarWithValues } from './repo';

function car(id: string, name: string, values: Record<string, string> = {}): CarWithValues {
  return {
    id,
    name,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null,
    values,
  };
}

const cars = [
  car('a', 'Slash 4x4', { motor: 'Vel neos', motor_size: '3660', esc_id: 'esc1' }),
  car('b', 'Rustler', { motor: 'Mamba', motor_size: '3665', esc_id: 'esc2' }),
  car('c', 'Bandit'),
];

const labels: Record<string, string> = {
  esc1: 'Castle Creations Sidewinder',
  esc2: 'Hobbywing QuicRun',
};

const escLabelFor = (escId: string) => labels[escId] ?? null;

describe('filterCars', () => {
  it('returns every car in order for an empty or blank query', () => {
    expect(filterCars(cars, '', escLabelFor)).toEqual(cars);
    expect(filterCars(cars, '   ', escLabelFor)).toEqual(cars);
  });

  it('matches names case-insensitively and trims the query', () => {
    expect(filterCars(cars, '  RUSTLER ', escLabelFor).map((item) => item.id)).toEqual(['b']);
  });

  it('matches motor and motor size', () => {
    expect(filterCars(cars, 'mamba', escLabelFor).map((item) => item.id)).toEqual(['b']);
    expect(filterCars(cars, '3660', escLabelFor).map((item) => item.id)).toEqual(['a']);
  });

  it('matches the ESC label from the lookup, including brand', () => {
    expect(filterCars(cars, 'castle', escLabelFor).map((item) => item.id)).toEqual(['a']);
    expect(filterCars(cars, 'quicrun', escLabelFor).map((item) => item.id)).toEqual(['b']);
  });

  it('ignores missing values and a missing ESC label', () => {
    expect(filterCars(cars, 'nothing', escLabelFor)).toEqual([]);
    expect(filterCars(cars, '3660', () => null).map((item) => item.id)).toEqual(['a']);
  });
});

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
