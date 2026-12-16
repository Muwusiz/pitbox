/**
 * @jest-environment node
 */
import { migrate } from './migrate';
import { setPref } from './prefs';
import {
  DEFAULT_SETTINGS,
  DISPLAY_UNITS,
  activeSettings,
  applySettings,
  readSettings,
  writeSetting,
} from './settings';
import { openTestDb } from './test-db';

function setup() {
  const db = openTestDb();

  migrate(db);

  return db;
}

afterEach(() => applySettings(DEFAULT_SETTINGS));

describe('settings', () => {
  it('reads defaults when nothing is stored', () => {
    expect(readSettings(setup())).toEqual(DEFAULT_SETTINGS);
  });

  it('reads stored values and falls back for bad ones', () => {
    const db = setup();

    writeSetting(db, 'unit_speed', 'km/h');
    writeSetting(db, 'volts_per_cell', 4.2);
    writeSetting(db, 'garage_stats', ['best_speed', 'nonsense', 'motor_kv']);
    writeSetting(db, 'section_order', ['gearing', 'car']);
    setPref(db, 'unit_weight', 'stone');
    setPref(db, 'accent_color', 'orange');

    const settings = readSettings(db);

    expect(settings.units).toEqual({ speed: 'km/h', weight: 'lb', torque: 'oz-in', length: 'mm' });
    expect(settings.voltsPerCell).toBe(4.2);
    expect(settings.garageStats).toEqual(['best_speed', 'motor_kv']);
    expect(settings.carLayout.map((section) => section.key)).toEqual([
      'gearing',
      'car',
      'maintenance',
      'electronics',
      'servo',
      'performance',
    ]);
    expect(settings.accentColor).toBe('orange');

    setPref(db, 'volts_per_cell', '-1');
    // 'todos' was a choice in 0.2.0; the card now always shows it.
    setPref(db, 'garage_stats', '["voltage","todos"]');
    expect(readSettings(db).garageStats).toEqual(['voltage']);
    setPref(db, 'garage_stats', 'not json');

    expect(readSettings(db).voltsPerCell).toBe(3.7);
    expect(readSettings(db).garageStats).toEqual(DEFAULT_SETTINGS.garageStats);
  });

  it('applies settings in place so DISPLAY_UNITS follows them', () => {
    const db = setup();

    writeSetting(db, 'unit_speed', 'km/h');
    applySettings(readSettings(db));

    expect(DISPLAY_UNITS.speed).toBe('km/h');
    expect(activeSettings.units).toBe(DISPLAY_UNITS);
  });
});