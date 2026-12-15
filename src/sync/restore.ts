/**
 * Turns a nightly backup into a file that Import data can read. Runs on a
 * computer through server/restore/run.mjs, never in the app.
 */
import { buildBackup, type Backup } from '../data/backup';
import type { Db } from '../data/db';
import { migrate } from '../data/migrate';
import { joinGarage, leaveGarage } from '../data/shared-garage';
import type { NumberedChange } from '../data/sync';

/** `db` has to be new and empty. `readPhoto` gives a photo's file as base64. */
export function restoreBackup(
  db: Db,
  baseJson: string,
  changesJsonl: string,
  readPhoto: (photoId: string) => string | null
): { backup: Backup; missingPhotos: number } {
  const changes = changesJsonl
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as NumberedChange);

  migrate(db);
  joinGarage(
    db,
    { garage_id: 'backup', member_id: 'backup', member_name: 'Backup', role: 'member' },
    JSON.parse(baseJson),
    changes,
    false
  );
  leaveGarage(db);

  const ids = new Map(
    db
      .all<{ id: string; file_path: string }>('SELECT id, file_path FROM photos')
      .map((photo) => [photo.file_path, photo.id])
  );
  const backup = buildBackup(db, (path) => readPhoto(ids.get(path) ?? ''));

  return {
    backup,
    missingPhotos: backup.tables.photos.filter(
      (photo) => photo.deleted_at === null && !(photo.file_path in backup.photoFiles)
    ).length,
  };
}
