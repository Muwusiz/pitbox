/** The order of the garage list, chosen on this phone. */
import { calcForCar } from './calc';
import { parseNumber } from './fields';
import type { CarWithValues } from './repo';
import type { GarageSort } from './settings';

export const SORT_LABELS: Record<GarageSort, string> = {
  own: 'My order',
  name: 'Name',
  top_speed: 'Calculated speed',
  best_speed: 'Measured speed',
  todos: 'To-dos',
};

/** Highest first, except names. Cars without the value go last, in their own order. */
export function sortCars(
  cars: readonly CarWithValues[],
  sort: GarageSort,
  openTodos: (carId: string) => number
): CarWithValues[] {
  if (sort === 'own') {
    return [...cars];
  }

  if (sort === 'name') {
    return [...cars].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
    );
  }

  const amount = (car: CarWithValues): number | null =>
    sort === 'top_speed'
      ? calcForCar(car.values).topSpeedKmh
      : sort === 'best_speed'
        ? parseNumber(car.values.best_speed_kmh)
        : openTodos(car.id);

  return cars
    .map((car) => ({ car, amount: amount(car) ?? -1 }))
    .sort((a, b) => b.amount - a.amount)
    .map(({ car }) => car);
}
