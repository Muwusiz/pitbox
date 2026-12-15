/**
 * Garage list search and reorder helpers.
 */
import type { CarWithValues } from './repo';

/** Cars matching a name, motor, motor size or ESC label query, in garage order. */
export function filterCars(
  cars: CarWithValues[],
  query: string,
  escLabelFor: (escId: string) => string | null
): CarWithValues[] {
  const text = query.trim().toLowerCase();

  if (text === '') {
    return cars;
  }

  return cars.filter((car) => {
    const fields = [car.name, car.values.motor, car.values.motor_size];

    if (fields.some((value) => (value ?? '').trim().toLowerCase().includes(text))) {
      return true;
    }

    const escId = (car.values.esc_id ?? '').trim();
    const escName = escId === '' ? null : escLabelFor(escId);

    return (escName ?? '').trim().toLowerCase().includes(text);
  });
}

/**
 * Id of the car that should come right after the moved car, or null at the end
 * of the list. SwiftUI's `destination` is the index before the move, so moving
 * down shifts the insert position by one.
 */
export function moveTarget(
  ids: string[],
  sourceIndex: number,
  destination: number
): string | null {
  if (
    !Number.isInteger(sourceIndex) ||
    sourceIndex < 0 ||
    sourceIndex >= ids.length ||
    !Number.isInteger(destination)
  ) {
    return null;
  }

  const others = ids.filter((_, index) => index !== sourceIndex);
  const insertAt = destination > sourceIndex ? destination - 1 : destination;

  if (insertAt <= 0) {
    return others[0] ?? null;
  }

  if (insertAt >= others.length) {
    return null;
  }

  return others[insertAt];
}
