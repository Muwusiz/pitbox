import { deletePhotoFile, hasPhotoFile, photoUri, putPhotoFile } from '@/lib/photo-files.web';
import { authHeader, garageUrl, type Credentials } from './api';
import type { PhotoFiles } from './client';

/** The web preview keeps photos in memory, so it fetches them again after a reload. */
export function photoTransfer(who: Credentials): PhotoFiles {
  const call = async (method: string, photoId: string, body?: Blob) => {
    const response = await fetch(`${garageUrl(who.garageId)}/photos/${photoId}`, {
      method,
      headers: authHeader(who),
      body,
    });

    if (!response.ok) {
      throw new Error(`Photo request answered ${response.status}`);
    }

    return response;
  };

  return {
    has: hasPhotoFile,
    remove: deletePhotoFile,
    async upload(photoId, path) {
      await call('PUT', photoId, await (await fetch(photoUri(path))).blob());
    },
    async download(photoId, path) {
      await putPhotoFile(path, await (await call('GET', photoId)).blob());
    },
  };
}
