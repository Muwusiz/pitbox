import { randomUUID } from 'expo-crypto';

/**
 * The web preview has no app file system. Photos are kept as data URLs in
 * memory for the current session, under the same relative path keys the
 * phone stores in SQLite, so the rest of the flow behaves the same.
 */
const photos = new Map<string, string>();

async function toDataUrl(uri: string): Promise<string> {
  try {
    const response = await fetch(uri);
    const blob = await response.blob();

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error('Could not read photo.'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return uri;
  }
}

export async function importPhoto(
  sourceUri: string,
  _maxDimension = 2048
): Promise<string> {
  const relativePath = `photos/${randomUUID()}.jpg`;

  photos.set(relativePath, await toDataUrl(sourceUri));

  return relativePath;
}

export function photoUri(relativePath: string): string {
  return photos.get(relativePath) ?? relativePath;
}

export function hasPhotoFile(relativePath: string): boolean {
  return photos.has(relativePath);
}

/** What to show for a photo, or null while its file is still on its way. */
export function photoSource(relativePath: string): string | null {
  return hasPhotoFile(relativePath) ? photoUri(relativePath) : null;
}

export async function putPhotoFile(relativePath: string, blob: Blob): Promise<void> {
  photos.set(relativePath, await toDataUrl(URL.createObjectURL(blob)));
}

export function deletePhotoFile(relativePath: string): void {
  photos.delete(relativePath);
}
