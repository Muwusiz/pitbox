/**
 * The saved place, in a file. Native code deletes it before the app starts when
 * Pitbox was swiped away, so it only comes back after iOS closed the app itself.
 */
import { File, Paths } from 'expo-file-system';

// Test versions keep their place apart, like the rest of their data.
const TESTING = __DEV__ || process.env.EXPO_PUBLIC_TEST_VERSION === '1';

/** Must match the names in plugins/keep-place.js. */
export const PLACE_FILE = TESTING ? 'place-test.json' : 'place.json';

const file = () => new File(Paths.document, PLACE_FILE);

/** The saved place, which is then forgotten, so a place that crashes the app can't come back. */
export function takePlace(): string | null {
  try {
    const saved = file();

    if (!saved.exists) {
      return null;
    }

    const text = saved.textSync();

    saved.delete();

    return text;
  } catch {
    return null;
  }
}

export function savePlace(text: string): void {
  try {
    const saved = file();

    saved.create({ overwrite: true });
    saved.writeSync(text);
  } catch {
    // Losing the place only means starting on the Garage tab.
  }
}
