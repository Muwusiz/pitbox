/**
 * @jest-environment node
 */
import { migrate } from './migrate';
import { getPref, setPref } from './prefs';
import { openTestDb } from './test-db';

describe('prefs', () => {
  it('stores, replaces and clears a preference without writing history', () => {
    const db = openTestDb();

    migrate(db);

    expect(getPref(db, 'volts_per_cell')).toBeNull();

    setPref(db, 'volts_per_cell', '3.7');
    setPref(db, 'volts_per_cell', '4.2');

    expect(getPref(db, 'volts_per_cell')).toBe('4.2');

    setPref(db, 'volts_per_cell', null);

    expect(getPref(db, 'volts_per_cell')).toBeNull();
    expect(db.all('SELECT * FROM history')).toEqual([]);
  });
});