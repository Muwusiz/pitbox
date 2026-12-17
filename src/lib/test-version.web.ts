/** Test versions are only for the phone. */
export const IS_TEST_VERSION = false;

export function canUseTestVersions(): boolean {
  return false;
}

export function testVersionDate(): Date | null {
  return null;
}

export async function startTestVersion(): Promise<void> {}

export async function updateTestVersion(): Promise<boolean> {
  return false;
}

export async function stopTestVersion(): Promise<void> {}

export function checkTestVersion(): void {}
