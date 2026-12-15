/** The web preview has no Keychain, and is only used for development. */
const NAME = 'shared-garage-key';

export function readKey(): string | null {
  return localStorage.getItem(NAME);
}

export function saveKey(key: string): void {
  localStorage.setItem(NAME, key);
}

export function forgetKey(): void {
  localStorage.removeItem(NAME);
}
