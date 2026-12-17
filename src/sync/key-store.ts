/**
 * This phone's key for the shared garage, kept in the iPhone's Keychain. It's
 * never in the database, so it can't end up in an export or a saved garage.
 */
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';

// Dev builds and test versions share the real app's Keychain, so a test garage
// needs its own name in it.
const TESTING = __DEV__ || process.env.EXPO_PUBLIC_TEST_VERSION === '1';
const NAME = TESTING ? 'shared-garage-key-dev' : 'shared-garage-key';
const CODE_NAME = TESTING ? 'recovery-code-dev' : 'recovery-code';

function secureStore(): typeof import('expo-secure-store') | null {
  // Loading the package throws in a dev build from before it was added.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return requireOptionalNativeModule('ExpoSecureStore') ? require('expo-secure-store') : null;
}

/** Only for those older dev builds, which keep their data apart from the real app. */
function devFile(): File {
  if (!__DEV__) {
    throw new Error('The Keychain is missing.');
  }

  return new File(Paths.document, 'shared-garage-key.dev');
}

export function readKey(): string | null {
  const store = secureStore();

  if (store) {
    return store.getItem(NAME);
  }

  const file = devFile();

  return file.exists ? file.textSync() : null;
}

export function saveKey(key: string): void {
  const store = secureStore();

  if (store) {
    store.setItem(NAME, key);
    return;
  }

  const file = devFile();

  file.create({ overwrite: true });
  file.writeSync(key);
}

export function forgetKey(): void {
  const store = secureStore();

  if (store) {
    void store.deleteItemAsync(NAME);
    return;
  }

  const file = devFile();

  if (file.exists) {
    file.delete();
  }
}

/** This garage's recovery code, if it was made or used on this phone. */
export function readRecoveryCode(garageId: string): string | null {
  const [id, code] = (secureStore()?.getItem(CODE_NAME) ?? '').split(' ');

  return id === garageId ? code : null;
}

export function saveRecoveryCode(garageId: string, code: string): void {
  secureStore()?.setItem(CODE_NAME, `${garageId} ${code}`);
}
