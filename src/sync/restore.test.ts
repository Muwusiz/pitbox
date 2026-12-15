/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { applyBackup, parseBackup } from '../data/backup';
import type { Db } from '../data/db';
import { migrate } from '../data/migrate';
import { addPhoto, listPhotos } from '../data/photos';
import {
  addTodo,
  createCar,
  deleteCar,
  listCars,
  listTodos,
  resetRepoDeps,
  setRepoDeps,
  setValue,
} from '../data/repo';
import { buildBase, startSharing } from '../data/shared-garage';
import { pendingChanges } from '../data/sync';
import { openTestDb } from '../data/test-db';
import { restoreBackup } from './restore';

beforeEach(() => setRepoDeps({ uuid: () => randomUUID() }));
afterEach(() => resetRepoDeps());

function newDb(): Db {
  const db = openTestDb();

  migrate(db);

  return db;
}

it('makes a file that brings back the garage as it was', () => {
  const garage = newDb();
  const old = createCar(garage, 'Old car').id;
  const kept = createCar(garage, 'Kraton').id;

  setValue(garage, kept, 'pinion', '16');

  const base = buildBase(garage);

  startSharing(
    garage,
    { garage_id: 'g', member_id: 'm', member_name: 'Ann', role: 'owner' },
    base
  );
  setValue(garage, kept, 'pinion', '22');
  deleteCar(garage, old);
  addTodo(garage, kept, 'Check diff oil');

  const photo = addPhoto(garage, kept, 'photos/a.jpg');

  addPhoto(garage, kept, 'photos/lost.jpg');

  const changes = pendingChanges(garage, 1000)
    .map((change, index) => JSON.stringify({ seq: index + 1, change }) + '\n')
    .join('');
  const { backup, missingPhotos } = restoreBackup(
    openTestDb(),
    JSON.stringify(base),
    changes,
    (id) => (id === photo.id ? 'AAAA' : null)
  );

  expect(missingPhotos).toBe(1);
  expect(backup.photoFiles).toEqual({ 'photos/a.jpg': 'AAAA' });

  const phone = newDb();

  applyBackup(phone, parseBackup(JSON.stringify(backup)), 'replace', () => {});
  expect(listCars(phone)).toEqual(listCars(garage));
  expect(listTodos(phone, kept)).toEqual(listTodos(garage, kept));
  expect(listPhotos(phone, kept)).toEqual(listPhotos(garage, kept));
});
