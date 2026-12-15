/**
 * @jest-environment node
 */
import { prepareDb } from './app-db';
import { currentVersion, latestVersion } from './migrate';
import { openTestDb } from './test-db';

describe('prepareDb', () => {
  it('brings a fresh database up to the latest schema', () => {
    const db = prepareDb(openTestDb);

    expect(currentVersion(db)).toBe(latestVersion);
  });

  it('creates the tables the garage reads', () => {
    const db = prepareDb(openTestDb);
    const rows = db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    );

    expect(rows.map((row) => row.name)).toEqual(
      expect.arrayContaining(['car_values', 'cars', 'history', 'maintenance', 'photos'])
    );
  });

  it('leaves an up-to-date database alone when opened again', () => {
    const db = prepareDb(openTestDb);

    expect(() => prepareDb(() => db)).not.toThrow();
    expect(currentVersion(db)).toBe(latestVersion);
  });
});
