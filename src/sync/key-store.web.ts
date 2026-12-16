/** The web preview has no Keychain, and is only used for development. */
const NAME = 'shared-garage-key';
const CODE_NAME = 'recovery-code';

export function readKey(): string | null {
  return localStorage.getItem(NAME);
}

export function saveKey(key: string): void {
  localStorage.setItem(NAME, key);
}

export function forgetKey(): void {
  localStorage.removeItem(NAME);
}

export function readRecoveryCode(garageId: string): string | null {
  const [id, code] = (localStorage.getItem(CODE_NAME) ?? '').split(' ');

  return id === garageId ? code : null;
}

export function saveRecoveryCode(garageId: string, code: string): void {
  localStorage.setItem(CODE_NAME, `${garageId} ${code}`);
}
