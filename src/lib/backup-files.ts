import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';

import { PHOTO_ROOT } from './photo-files';

/** File name for an export: Pitbox YYYY-MM-DD.json, on the phone's local day. */
function backupFileName(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `Pitbox ${year}-${month}-${day}.json`;
}

/** Write the backup JSON to the cache folder and open the share sheet. False when it's closed without saving. */
export async function exportBackup(json: string): Promise<boolean> {
  const file = new File(Paths.cache, backupFileName(new Date()));

  if (!file.exists) {
    file.create({ intermediates: true, overwrite: true });
  }

  await file.write(json);

  const { action } = await Share.share({ url: file.uri });

  return action !== Share.dismissedAction;
}

/** Pick a JSON file and return its text, or null when the picker is cancelled. */
export async function pickBackup(): Promise<string | null> {
  const picked = await File.pickFileAsync({
    mimeTypes: ['application/json', 'text/json'],
  });

  if (picked.canceled) {
    return null;
  }

  return picked.result.text();
}

/** Read a stored photo as base64, or null when the file is missing. */
export function readPhotoBase64(relativePath: string): string | null {
  const file = new File(PHOTO_ROOT, relativePath);

  if (!file.exists) {
    return null;
  }

  try {
    return file.base64Sync();
  } catch {
    return null;
  }
}

/** Write a stored photo from base64 under the app's documents folder. */
export function writePhotoBase64(relativePath: string, base64: string): void {
  const file = new File(PHOTO_ROOT, relativePath);
  const parent = file.parentDirectory;

  if (!parent.exists) {
    parent.create({ intermediates: true, idempotent: true });
  }

  if (!file.exists) {
    file.create({ intermediates: true, overwrite: true });
  }

  file.writeSync(base64, { encoding: 'base64' });
}
