/**
 * @jest-environment node
 */
import type { Db } from './db';
import { migrate } from './migrate';
import {
  addPhoto,
  countPurgeablePhotos,
  coverPhoto,
  coverPhotos,
  deletePhoto,
  listPhotos,
  movePhoto,
  purgeDeletedPhotos,
} from './photos';
import {
  createCar,
  deleteCar,
  resetRepoDeps,
  setRepoDeps,
  undo,
  type HistoryEntry,
} from './repo';
import { openTestDb } from './test-db';

let clock = 0;
let ids = 0;

function setup(): Db {
  const db = openTestDb();

  migrate(db);

  return db;
}

function history(db: Db): HistoryEntry[] {
  return db.all<HistoryEntry>('SELECT * FROM history ORDER BY rowid ASC');
}

function lastHistory(db: Db): HistoryEntry {
  const entries = history(db);

  return entries[entries.length - 1];
}

function photoIds(db: Db, carId: string): string[] {
  return listPhotos(db, carId).map((photo) => photo.id);
}

beforeEach(() => {
  clock = 0;
  ids = 0;
  setRepoDeps({
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, 0, clock++)).toISOString(),
    uuid: () => {
      ids += 1;

      return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
    },
  });
});

afterEach(() => {
  resetRepoDeps();
});

describe('addPhoto', () => {
  it('appends a photo for the car and records the create', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const other = createCar(db, 'Talion');

    const first = addPhoto(db, car.id, 'photos/first.jpg');
    const second = addPhoto(db, car.id, 'photos/second.jpg');

    expect(first).toMatchObject({
      car_id: car.id,
      file_path: 'photos/first.jpg',
      sort_order: 0,
      deleted_at: null,
    });
    expect(first.created_at).toBe(
      history(db).find((entry) => entry.target_id === first.id)?.changed_at
    );
    expect(second.sort_order).toBeGreaterThan(first.sort_order);
    expect(photoIds(db, car.id)).toEqual([first.id, second.id]);
    expect(listPhotos(db, other.id)).toEqual([]);
    expect(lastHistory(db)).toMatchObject({
      car_id: car.id,
      kind: 'create',
      target: 'photo',
      target_id: second.id,
      field_key: null,
      old_value: null,
      new_value: 'photos/second.jpg',
    });
  });

  it('rejects blank, absolute and unknown-car paths', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const before = history(db).length;

    expect(() => addPhoto(db, car.id, '   ')).toThrow('A photo needs a file path.');
    expect(() => addPhoto(db, car.id, '/var/mobile/photo.jpg')).toThrow(
      'Photo paths must be relative.'
    );
    expect(() => addPhoto(db, car.id, 'file:///tmp/photo.jpg')).toThrow(
      'Photo paths must be relative.'
    );
    expect(() => addPhoto(db, 'nope', 'photos/a.jpg')).toThrow(
      'Car nope no longer exists.'
    );
    expect(history(db)).toHaveLength(before);
  });
});

describe('deletePhoto', () => {
  it('soft deletes the photo, keeps the row and file path and records the delete', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const first = addPhoto(db, car.id, 'photos/first.jpg');
    const second = addPhoto(db, car.id, 'photos/second.jpg');

    deletePhoto(db, first.id);

    expect(photoIds(db, car.id)).toEqual([second.id]);
    expect(coverPhoto(db, car.id)?.id).toBe(second.id);
    const row = db.get<{ file_path: string; deleted_at: string | null }>(
      'SELECT file_path, deleted_at FROM photos WHERE id = ?',
      [first.id]
    );

    expect(row?.file_path).toBe('photos/first.jpg');
    expect(row?.deleted_at).not.toBeNull();
    expect(lastHistory(db)).toMatchObject({
      car_id: car.id,
      kind: 'delete',
      target: 'photo',
      target_id: first.id,
      field_key: null,
      old_value: null,
    });

    const before = history(db).length;

    deletePhoto(db, first.id);
    expect(history(db)).toHaveLength(before);
  });

  it('throws for a photo that does not exist', () => {
    const db = setup();

    expect(() => deletePhoto(db, 'missing')).toThrow('Photo missing no longer exists.');
  });
});

describe('movePhoto', () => {
  it('moves a photo before another one or to the end and records reorders', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const a = addPhoto(db, car.id, 'photos/a.jpg');
    const b = addPhoto(db, car.id, 'photos/b.jpg');
    const c = addPhoto(db, car.id, 'photos/c.jpg');

    movePhoto(db, c.id, a.id);
    expect(photoIds(db, car.id)).toEqual([c.id, a.id, b.id]);
    expect(lastHistory(db)).toMatchObject({
      car_id: car.id,
      kind: 'reorder',
      target: 'photo',
      target_id: c.id,
      field_key: 'sort_order',
      old_value: String(c.sort_order),
      new_value: String(coverPhoto(db, car.id)?.sort_order),
    });

    movePhoto(db, c.id, null);
    expect(photoIds(db, car.id)).toEqual([a.id, b.id, c.id]);
    expect(lastHistory(db)).toMatchObject({
      kind: 'reorder',
      target: 'photo',
      target_id: c.id,
      new_value: String(c.sort_order),
    });

    const before = history(db).length;

    movePhoto(db, a.id, b.id);
    expect(history(db)).toHaveLength(before);
    expect(photoIds(db, car.id)).toEqual([a.id, b.id, c.id]);
  });

  it('rejects moving onto itself or before a photo from another car', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const other = createCar(db, 'Talion');
    const a = addPhoto(db, car.id, 'photos/a.jpg');
    const otherPhoto = addPhoto(db, other.id, 'photos/other.jpg');

    expect(() => movePhoto(db, a.id, a.id)).toThrow(
      'A photo cannot be moved before itself.'
    );
    expect(() => movePhoto(db, a.id, 'missing')).toThrow(
      'Cannot move photo: missing was not found on this car.'
    );
    expect(() => movePhoto(db, a.id, otherPhoto.id)).toThrow(
      `Cannot move photo: ${otherPhoto.id} was not found on this car.`
    );
  });
});

describe('covers', () => {
  it('gets every car cover in one map and skips deleted photos', () => {
    const db = setup();
    const firstCar = createCar(db, 'Slash');
    const secondCar = createCar(db, 'Talion');
    const thirdCar = createCar(db, 'Mini-B');
    const first = addPhoto(db, firstCar.id, 'photos/slash-1.jpg');
    addPhoto(db, firstCar.id, 'photos/slash-2.jpg');
    addPhoto(db, secondCar.id, 'photos/talion.jpg');

    expect(coverPhoto(db, firstCar.id)?.id).toBe(first.id);
    expect(coverPhoto(db, thirdCar.id)).toBeUndefined();
    expect(coverPhotos(db)).toEqual(
      new Map([
        [firstCar.id, 'photos/slash-1.jpg'],
        [secondCar.id, 'photos/talion.jpg'],
      ])
    );

    deletePhoto(db, first.id);

    expect(coverPhotos(db).get(firstCar.id)).toBe('photos/slash-2.jpg');
  });

  it('picks photo number dayIndex % count in local time for daily covers', () => {
    const db = setup();
    const firstCar = createCar(db, 'Slash');
    const secondCar = createCar(db, 'Talion');
    addPhoto(db, firstCar.id, 'photos/slash-1.jpg');
    addPhoto(db, firstCar.id, 'photos/slash-2.jpg');
    addPhoto(db, firstCar.id, 'photos/slash-3.jpg');
    addPhoto(db, secondCar.id, 'photos/talion-1.jpg');
    addPhoto(db, secondCar.id, 'photos/talion-2.jpg');

    const day3 = new Date(2026, 0, 3, 12, 0, 0);
    const day4 = new Date(2026, 0, 4, 12, 0, 0);
    const index3 = Math.floor(Date.UTC(2026, 0, 3) / 86_400_000);
    const index4 = Math.floor(Date.UTC(2026, 0, 4) / 86_400_000);
    const slash = ['photos/slash-1.jpg', 'photos/slash-2.jpg', 'photos/slash-3.jpg'];
    const talion = ['photos/talion-1.jpg', 'photos/talion-2.jpg'];

    expect(coverPhotos(db, 'first', day3)).toEqual(
      new Map([
        [firstCar.id, 'photos/slash-1.jpg'],
        [secondCar.id, 'photos/talion-1.jpg'],
      ])
    );
    expect(coverPhotos(db, 'daily', day3)).toEqual(
      new Map([
        [firstCar.id, slash[index3 % slash.length]],
        [secondCar.id, talion[index3 % talion.length]],
      ])
    );
    expect(coverPhotos(db, 'daily', day4)).toEqual(
      new Map([
        [firstCar.id, slash[index4 % slash.length]],
        [secondCar.id, talion[index4 % talion.length]],
      ])
    );
    expect(coverPhotos(db, 'daily', day4).get(firstCar.id)).not.toBe(
      coverPhotos(db, 'daily', day3).get(firstCar.id)
    );
  });
});

describe('purging deleted photos', () => {
  it('hard-deletes old soft-deleted photos and calls deleteFile for each', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setRepoDeps({ now: () => '2026-01-01T00:00:00.000Z' });
    const oldA = addPhoto(db, car.id, 'photos/old-a.jpg');
    const oldB = addPhoto(db, car.id, 'photos/old-b.jpg');
    const keep = addPhoto(db, car.id, 'photos/keep.jpg');
    deletePhoto(db, oldA.id);
    deletePhoto(db, oldB.id);

    setRepoDeps({ now: () => '2026-01-20T00:00:00.000Z' });
    const recent = addPhoto(db, car.id, 'photos/recent.jpg');
    deletePhoto(db, recent.id);

    setRepoDeps({ now: () => '2026-02-05T00:00:00.000Z' });
    expect(countPurgeablePhotos(db, 30)).toBe(2);

    const deleted: string[] = [];
    const removed = purgeDeletedPhotos(db, 30, (path) => {
      deleted.push(path);
    });

    expect(removed).toBe(2);
    expect(deleted).toEqual(['photos/old-a.jpg', 'photos/old-b.jpg']);
    expect(countPurgeablePhotos(db, 30)).toBe(0);
    expect(
      db
        .all<{ file_path: string }>('SELECT file_path FROM photos ORDER BY file_path ASC')
        .map((row) => row.file_path)
    ).toEqual(['photos/keep.jpg', 'photos/recent.jpg']);

    setRepoDeps({ now: () => '2026-02-20T00:00:00.000Z' });
    expect(countPurgeablePhotos(db, 30)).toBe(1);
    const later: string[] = [];
    expect(
      purgeDeletedPhotos(db, 30, (path) => {
        later.push(path);
      })
    ).toBe(1);
    expect(later).toEqual(['photos/recent.jpg']);
    expect(listPhotos(db, car.id).map((photo) => photo.id)).toEqual([keep.id]);
  });

  it('does nothing when there are no photos old enough', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setRepoDeps({ now: () => '2026-01-01T00:00:00.000Z' });
    const photo = addPhoto(db, car.id, 'photos/a.jpg');
    deletePhoto(db, photo.id);

    const deleted: string[] = [];

    setRepoDeps({ now: () => '2026-01-31T00:00:00.000Z' });
    expect(countPurgeablePhotos(db, 30)).toBe(0);
    expect(
      purgeDeletedPhotos(db, 30, (path) => {
        deleted.push(path);
      })
    ).toBe(0);
    expect(deleted).toEqual([]);

    setRepoDeps({ now: () => '2026-01-31T00:00:00.001Z' });
    expect(countPurgeablePhotos(db, 30)).toBe(1);
    expect(
      purgeDeletedPhotos(db, 30, (path) => {
        deleted.push(path);
      })
    ).toBe(1);
    expect(deleted).toEqual(['photos/a.jpg']);
  });
});

describe('photo undo', () => {
  it('undoes and redoes a create', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const photo = addPhoto(db, car.id, 'photos/a.jpg');
    const create = lastHistory(db);

    undo(db, create.id);
    expect(listPhotos(db, car.id)).toEqual([]);
    expect(
      db.get<{ deleted_at: string | null }>(
        'SELECT deleted_at FROM photos WHERE id = ?',
        [photo.id]
      )?.deleted_at
    ).not.toBeNull();

    undo(db, lastHistory(db).id);
    expect(photoIds(db, car.id)).toEqual([photo.id]);
  });

  it('undoes and redoes a delete', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const photo = addPhoto(db, car.id, 'photos/a.jpg');

    deletePhoto(db, photo.id);
    undo(db, lastHistory(db).id);
    expect(photoIds(db, car.id)).toEqual([photo.id]);

    undo(db, lastHistory(db).id);
    expect(listPhotos(db, car.id)).toEqual([]);
  });

  it('undoes and redoes a reorder', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const a = addPhoto(db, car.id, 'photos/a.jpg');
    const b = addPhoto(db, car.id, 'photos/b.jpg');
    const c = addPhoto(db, car.id, 'photos/c.jpg');

    movePhoto(db, c.id, a.id);
    expect(photoIds(db, car.id)).toEqual([c.id, a.id, b.id]);

    undo(db, lastHistory(db).id);
    expect(photoIds(db, car.id)).toEqual([a.id, b.id, c.id]);
    expect(listPhotos(db, car.id).find((photo) => photo.id === c.id)?.sort_order).toBe(
      c.sort_order
    );

    undo(db, lastHistory(db).id);
    expect(photoIds(db, car.id)).toEqual([c.id, a.id, b.id]);
  });

  it('leaves photos in place when their car is deleted', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const photo = addPhoto(db, car.id, 'photos/a.jpg');

    deleteCar(db, car.id);

    expect(photoIds(db, car.id)).toEqual([photo.id]);
    expect(coverPhotos(db).get(car.id)).toBe('photos/a.jpg');
  });

  it('rolls back the photo when its history row fails', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    let calls = 0;

    setRepoDeps({
      uuid: () => {
        calls += 1;

        if (calls === 2) {
          throw new Error('history id failure');
        }

        return `photo-id-${calls}`;
      },
    });

    expect(() => addPhoto(db, car.id, 'photos/a.jpg')).toThrow('history id failure');
    expect(listPhotos(db, car.id)).toHaveLength(0);
    expect(history(db).map((entry) => entry.target)).toEqual(['car']);
  });
});
