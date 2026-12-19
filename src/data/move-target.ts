/** Where a dragged row lands. */

/**
 * Id of the item that should come right after the moved one, or null at the end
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
