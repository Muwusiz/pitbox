import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** The "Standard" photo quality from PLAN: longest side at most 2048 px. */
export const DEFAULT_PHOTO_MAX_DIMENSION = 2048;

const PHOTOS_FOLDER = 'photos';

/**
 * Stored photo paths start from here. Dev builds and test versions have their own
 * place, so removing a photo there can't touch one from the real garage.
 */
export const PHOTO_ROOT =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_VERSION === '1'
    ? new Directory(Paths.document, 'test-data')
    : Paths.document;

function photosDirectory(): Directory {
  const directory = new Directory(PHOTO_ROOT, PHOTOS_FOLDER);

  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }

  return directory;
}

/**
 * Resize an image to fit within `maxDimension` on its longest side, save it as
 * JPEG in the app's photos folder and return its relative path.
 */
export async function importPhoto(
  sourceUri: string,
  maxDimension = DEFAULT_PHOTO_MAX_DIMENSION
): Promise<string> {
  const context = ImageManipulator.manipulate(sourceUri, {
    maxWidth: maxDimension,
    maxHeight: maxDimension,
  });

  try {
    const image = await context.renderAsync();

    try {
      const saved = await image.saveAsync({
        compress: 0.85,
        format: SaveFormat.JPEG,
      });
      const filename = `${randomUUID()}.jpg`;
      const destination = new File(photosDirectory(), filename);

      await new File(saved.uri).copy(destination);

      return `${PHOTOS_FOLDER}/${filename}`;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** Turn a stored relative photo path into a file URI for display. */
export function photoUri(relativePath: string): string {
  return new File(PHOTO_ROOT, relativePath).uri;
}

/** Whether the file is on this phone. In a shared garage it can still be on its way. */
export function hasPhotoFile(relativePath: string): boolean {
  return new File(PHOTO_ROOT, relativePath).exists;
}

/** What to show for a photo, or null while its file is still on its way. */
export function photoSource(relativePath: string): string | null {
  return hasPhotoFile(relativePath) ? photoUri(relativePath) : null;
}

/** Permanently delete a stored photo file. Does nothing if it is already gone. */
export function deletePhotoFile(relativePath: string): void {
  const file = new File(PHOTO_ROOT, relativePath);

  if (file.exists) {
    file.delete();
  }
}
