/**
 * Repository functions for car photos.
 *
 * Photos are files in the app's storage referenced by relative path, so the
 * database stays valid when the app container moves. Deletes are soft so the
 * file can stay on disk until history cleanup (M7) and the delete can be undone.
 */
import type { Db } from './db';
import { getRepoDeps, type HistoryEntry } from './repo';
import type { CoverPhotoMode } from './settings';

export interface Photo {
  id: string;
  car_id: string;
  file_path: string;
  sort_order: number;
  created_at: string;
  deleted_at: string | null;
}

const PHOTO_COLUMNS = 'id, car_id, file_path, sort_order, created_at, deleted_at';
const HISTORY_COLUMNS =
  'id, car_id, kind, target, target_id, field_key, old_value, new_value, undoes_id, changed_at';

export function addPhoto(db: Db, carId: string, filePath: string): Photo {
  const path = requireRelativePath(filePath);

  return db.transaction(() => {
    requireCar(db, carId);

    const { now, uuid } = getRepoDeps();
    const row = db.get<{ largest: number | null }>(
      'SELECT MAX(sort_order) AS largest FROM photos WHERE car_id = ? AND deleted_at IS NULL',
      [carId]
    );
    const sortOrder = (row?.largest ?? -1) + 1;
    const id = uuid();
    const at = now();

    db.run(
      `INSERT INTO photos (id, car_id, file_path, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [id, carId, path, sortOrder, at]
    );

    writeHistory(db, {
      car_id: carId,
      kind: 'create',
      target: 'photo',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: path,
      changed_at: at,
    });

    return requirePhoto(db, id);
  });
}

export function deletePhoto(db: Db, photoId: string): Photo {
  return db.transaction(() => {
    const photo = requirePhoto(db, photoId);

    if (photo.deleted_at !== null) {
      return photo;
    }

    const at = getRepoDeps().now();

    db.run('UPDATE photos SET deleted_at = ? WHERE id = ?', [at, photoId]);

    writeHistory(db, {
      car_id: photo.car_id,
      kind: 'delete',
      target: 'photo',
      target_id: photoId,
      field_key: null,
      old_value: null,
      new_value: at,
      changed_at: at,
    });

    return requirePhoto(db, photoId);
  });
}

/**
 * Put `photoId` immediately before `beforePhotoId` on its car, or at the end
 * when `beforePhotoId` is null. Only the moved photo's `sort_order` changes.
 */
export function movePhoto(
  db: Db,
  photoId: string,
  beforePhotoId: string | null
): Photo {
  return db.transaction(() => {
    const photo = requirePhoto(db, photoId);

    if (beforePhotoId === photoId) {
      throw new Error('A photo cannot be moved before itself.');
    }

    const active = listPhotos(db, photo.car_id);
    const others = active.filter((candidate) => candidate.id !== photoId);

    let index: number;

    if (beforePhotoId === null) {
      index = others.length;
    } else {
      index = others.findIndex((candidate) => candidate.id === beforePhotoId);

      if (index === -1) {
        throw new Error(
          `Cannot move photo: ${beforePhotoId} was not found on this car.`
        );
      }
    }

    const previous = others[index - 1];
    const next = others[index];
    let sortOrder: number;

    if (previous && next) {
      sortOrder = (previous.sort_order + next.sort_order) / 2;
    } else if (previous) {
      sortOrder = previous.sort_order + 1;
    } else if (next) {
      sortOrder = next.sort_order - 1;
    } else {
      sortOrder = 0;
    }

    if (sortOrder === photo.sort_order) {
      return photo;
    }

    const at = getRepoDeps().now();

    db.run('UPDATE photos SET sort_order = ? WHERE id = ?', [sortOrder, photoId]);

    writeHistory(db, {
      car_id: photo.car_id,
      kind: 'reorder',
      target: 'photo',
      target_id: photoId,
      field_key: 'sort_order',
      old_value: String(photo.sort_order),
      new_value: String(sortOrder),
      changed_at: at,
    });

    return requirePhoto(db, photoId);
  });
}

export function listPhotos(db: Db, carId: string): Photo[] {
  return db.all<Photo>(
    `SELECT ${PHOTO_COLUMNS} FROM photos
     WHERE car_id = ? AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC, id ASC`,
    [carId]
  );
}

export function coverPhoto(db: Db, carId: string): Photo | undefined {
  return db.get<Photo>(
    `SELECT ${PHOTO_COLUMNS} FROM photos
     WHERE car_id = ? AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC, id ASC
     LIMIT 1`,
    [carId]
  );
}

/** Whole local calendar days since 1 January 1970. */
function localDayIndex(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
  );
}

/**
 * Every car's cover photo in one query. `first` uses the first active photo;
 * `daily` picks photo number `dayIndex % count` on the local day.
 */
export function coverPhotos(
  db: Db,
  mode: CoverPhotoMode = 'first',
  now: Date = new Date()
): Map<string, string> {
  const rows = db.all<{ car_id: string; file_path: string }>(
    `SELECT car_id, file_path FROM photos
     WHERE deleted_at IS NULL
     ORDER BY car_id ASC, sort_order ASC, created_at ASC, id ASC`
  );
  const byCar = new Map<string, string[]>();

  for (const row of rows) {
    const paths = byCar.get(row.car_id) ?? [];

    paths.push(row.file_path);
    byCar.set(row.car_id, paths);
  }

  const dayIndex = localDayIndex(now);
  const covers = new Map<string, string>();

  for (const [carId, paths] of byCar) {
    if (paths.length === 0) {
      continue;
    }

    const index =
      mode === 'daily' ? ((dayIndex % paths.length) + paths.length) % paths.length : 0;

    covers.set(carId, paths[index]);
  }

  return covers;
}

function purgeCutoff(olderThanDays: number): string {
  const now = Date.parse(getRepoDeps().now());

  return new Date(now - olderThanDays * 86_400_000).toISOString();
}

/** How many soft-deleted photos are older than `olderThanDays` days. */
export function countPurgeablePhotos(db: Db, olderThanDays: number): number {
  const row = db.get<{ count: number }>(
    `SELECT COUNT(*) AS count FROM photos
     WHERE deleted_at IS NOT NULL AND deleted_at < ?`,
    [purgeCutoff(olderThanDays)]
  );

  return row?.count ?? 0;
}

/**
 * Permanently remove soft-deleted photos older than `olderThanDays` days and
 * call `deleteFile` with each removed photo's relative path.
 */
export function purgeDeletedPhotos(
  db: Db,
  olderThanDays: number,
  deleteFile: (relativePath: string) => void
): number {
  const rows = db.all<{ id: string; file_path: string }>(
    `SELECT id, file_path FROM photos
     WHERE deleted_at IS NOT NULL AND deleted_at < ?
     ORDER BY deleted_at ASC, id ASC`,
    [purgeCutoff(olderThanDays)]
  );

  if (rows.length === 0) {
    return 0;
  }

  db.transaction(() => {
    for (const row of rows) {
      db.run('DELETE FROM photos WHERE id = ?', [row.id]);
    }
  });

  for (const row of rows) {
    deleteFile(row.file_path);
  }

  return rows.length;
}

function requireCar(db: Db, carId: string): void {
  const car = db.get<{ id: string }>('SELECT id FROM cars WHERE id = ?', [carId]);

  if (!car) {
    throw new Error(`Car ${carId} no longer exists.`);
  }
}

function requirePhoto(db: Db, photoId: string): Photo {
  const photo = db.get<Photo>(
    `SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = ?`,
    [photoId]
  );

  if (!photo) {
    throw new Error(`Photo ${photoId} no longer exists.`);
  }

  return photo;
}

function requireRelativePath(filePath: string): string {
  const path = filePath.trim();

  if (path === '') {
    throw new Error('A photo needs a file path.');
  }

  if (
    path.startsWith('/') ||
    path.startsWith('\\') ||
    path.startsWith('file://') ||
    /^[A-Za-z]:[\\/]/.test(path)
  ) {
    throw new Error('Photo paths must be relative.');
  }

  return path;
}

type PhotoHistoryInput = Pick<
  HistoryEntry,
  | 'car_id'
  | 'kind'
  | 'target'
  | 'target_id'
  | 'field_key'
  | 'old_value'
  | 'new_value'
  | 'changed_at'
> & { undoes_id?: string | null };

function writeHistory(db: Db, input: PhotoHistoryInput): HistoryEntry {
  const entry: HistoryEntry = {
    id: getRepoDeps().uuid(),
    car_id: input.car_id,
    kind: input.kind,
    target: input.target,
    target_id: input.target_id,
    field_key: input.field_key,
    old_value: input.old_value,
    new_value: input.new_value,
    undoes_id: input.undoes_id ?? null,
    changed_at: input.changed_at,
  };

  db.run(
    `INSERT INTO history (${HISTORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.car_id,
      entry.kind,
      entry.target,
      entry.target_id,
      entry.field_key,
      entry.old_value,
      entry.new_value,
      entry.undoes_id,
      entry.changed_at,
    ]
  );

  return entry;
}
