/**
 * Test versions: newer code for this release, run without installing anything.
 * Only people in the garage the server allows can get one (server/src/test-routes.ts).
 *
 * A test version keeps its own cars (data/db.expo.ts) and its own sharing key
 * (sync/key-store.ts). The normal app never looks for updates.
 */
import { requireOptionalNativeModule } from 'expo';

/** Set when a test version is published, so it can't be switched on by mistake. */
export const IS_TEST_VERSION = process.env.EXPO_PUBLIC_TEST_VERSION === '1';

/** The same name as in app.json, which Expo requires. */
const PASS_HEADER = 'Pitbox-Test-Pass';

type Updates = typeof import('expo-updates');

/** Null in dev builds, which get their code from the PC instead. */
function updates(): Updates | null {
  if (!requireOptionalNativeModule('ExpoUpdates')) {
    return null;
  }

  // Loading the package throws in a dev build from before it was added.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const library: Updates = require('expo-updates');

  return library.isEnabled && !__DEV__ ? library : null;
}

export function canUseTestVersions(): boolean {
  return updates() !== null;
}

/** When the running test version was published. */
export function testVersionDate(): Date | null {
  return IS_TEST_VERSION ? (updates()?.createdAt ?? null) : null;
}

/** Download the newest test version and restart into it. */
export async function startTestVersion(pass: string): Promise<void> {
  const library = updates();

  if (!library) {
    return;
  }

  library.setUpdateRequestHeadersOverride({ [PASS_HEADER]: pass });

  try {
    if (!(await library.fetchUpdateAsync()).isNew) {
      throw new Error("There's no test version for this release.");
    }

    await library.reloadAsync();
  } catch (error) {
    // Without the pass, the next start is the normal app again.
    library.setUpdateRequestHeadersOverride(null);
    throw error;
  }
}

/** Restart into a newer test version. False when this is the newest. */
export async function updateTestVersion(): Promise<boolean> {
  const library = updates();

  if (!library || !(await library.fetchUpdateAsync()).isNew) {
    return false;
  }

  await library.reloadAsync();

  return true;
}

/** Restart into the installed app. This works offline. */
export async function stopTestVersion(): Promise<void> {
  const library = updates();

  library?.setUpdateRequestHeadersOverride(null);
  await library?.reloadAsync();
}

/**
 * Run once when the app starts. A test version downloads the newest one, which
 * runs from the next start, so one with a broken Settings screen can still be
 * fixed. It doesn't restart into it: if that version crashes, Pitbox skips it on
 * the next start instead of downloading it and crashing again.
 * The normal app starts by itself when a test version can't, and then drops the
 * pass so it stays normal.
 */
export function checkTestVersion(): void {
  if (IS_TEST_VERSION) {
    updates()
      ?.fetchUpdateAsync()
      .catch(() => {});
    return;
  }

  updates()?.setUpdateRequestHeadersOverride(null);
}
