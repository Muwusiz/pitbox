import { Directory, File, Paths, UploadType } from 'expo-file-system';

import { PHOTO_ROOT, deletePhotoFile, hasPhotoFile } from '@/lib/photo-files';
import { authHeader, garageUrl, type Credentials } from './api';
import type { PhotoFiles } from './client';

/** Moves photo files between the phone and the shared garage. */
export function photoTransfer(who: Credentials): PhotoFiles {
  const url = (photoId: string) => `${garageUrl(who.garageId)}/photos/${photoId}`;
  const headers = authHeader(who);

  return {
    has: hasPhotoFile,
    remove: deletePhotoFile,
    async upload(photoId, path) {
      const result = await new File(PHOTO_ROOT, path).upload(url(photoId), {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers: { ...headers, 'Content-Type': 'image/jpeg' },
      });

      if (result.status >= 300) {
        throw new Error(`Photo upload answered ${result.status}`);
      }
    },
    async download(photoId, path) {
      // Moved into place when complete, so half a photo is never shown or kept.
      const part = new File(Paths.cache, `${photoId}.part`);
      const target = new File(PHOTO_ROOT, path);

      if (part.exists) {
        part.delete();
      }

      await File.downloadFileAsync(url(photoId), part, { headers });
      new Directory(target.parentDirectory.uri).create({ intermediates: true, idempotent: true });
      await part.move(target);
    },
  };
}
