/**
 * The web preview always opens at its address, so it keeps no place: opening
 * where it was would fight the address bar.
 */
export function takePlace(): string | null {
  return null;
}

export function savePlace(_text: string): void {}
