/**
 * Personal preferences for this phone: settings and bookkeeping such as the
 * last export time. Stored in the `prefs` table as text. Not recorded in
 * history and never shared. An export holds the settings, not the bookkeeping.
 */
import type { Db } from './db';
import { getRepoDeps } from './repo';

/** Every preference key. Add new ones here so the names stay in one place. */
export type PrefKey =
  | 'last_export_at'
  /** Versions up to 0.2.0; `car_layout` replaced it. */
  | 'section_order'
  | 'car_layout'
  | 'garage_stats'
  | 'garage_sort'
  | 'unit_speed'
  | 'unit_weight'
  | 'unit_torque'
  | 'unit_length'
  | 'volts_per_cell'
  | 'accent_color'
  | 'cover_photo'
  | 'photo_quality';

/** Everything chosen in Settings, which goes into an export. */
const SETTING_KEYS: readonly PrefKey[] = [
  'section_order',
  'car_layout',
  'garage_stats',
  'garage_sort',
  'unit_speed',
  'unit_weight',
  'unit_torque',
  'unit_length',
  'volts_per_cell',
  'accent_color',
  'cover_photo',
  'photo_quality',
];

/** The settings that were changed from their defaults, as stored. */
export function exportSettings(db: Db): Record<string, string> {
  return Object.fromEntries(
    SETTING_KEYS.flatMap((key) => {
      const value = getPref(db, key);

      return value === null ? [] : [[key, value]];
    })
  );
}

/** Put exported settings back. Any that aren't in the export go to their defaults. */
export function importSettings(db: Db, settings: Record<string, string>): void {
  for (const key of SETTING_KEYS) {
    setPref(db, key, settings[key] ?? null);
  }
}

/** The stored text for `key`, or null when it was never set. */
export function getPref(db: Db, key: PrefKey): string | null {
  const row = db.get<{ value: string }>('SELECT value FROM prefs WHERE key = ?', [key]);

  return row?.value ?? null;
}

/** Store `value` for `key`; null removes it (back to the default). */
export function setPref(db: Db, key: PrefKey, value: string | null): void {
  if (value === null) {
    db.run('DELETE FROM prefs WHERE key = ?', [key]);
    return;
  }

  db.run(
    `INSERT INTO prefs (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, getRepoDeps().now()]
  );
}
