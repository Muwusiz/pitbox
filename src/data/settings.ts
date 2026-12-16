/**
 * The app's settings, read from the `prefs` table with defaults for anything
 * not set yet.
 *
 * `activeSettings` holds the values screens use right now. The store refreshes
 * it from the database when the app opens and after every change, so display
 * code can read it (through `DISPLAY_UNITS` and `activeVoltsPerCell()`) without
 * each screen passing settings around.
 */
import { allCustomFields, type CustomField } from './custom-fields';
import type { Db } from './db';
import { customKey, setCustomFields } from './fields';
import { completeLayout, parseLayout, type LayoutSection } from './layout';
import { getPref, setPref, type PrefKey } from './prefs';
import {
  LENGTH_UNITS,
  SPEED_UNITS,
  TORQUE_UNITS,
  WEIGHT_UNITS,
  type LengthUnit,
  type SpeedUnit,
  type TorqueUnit,
  type WeightUnit,
} from './units';

export type CoverPhotoMode = 'first' | 'daily';
export type PhotoQuality = 'smaller' | 'standard' | 'best';

/** Garage list stats that can show on each car. */
export type GarageStat =
  | 'top_speed'
  | 'voltage'
  | 'best_speed'
  | 'motor_kv'
  | 'fdr'
  | 'rollout'
  | 'motor_rpm'
  | 'weight';

/** How many stats fit across one garage card. */
export const MAX_GARAGE_STATS = 4;

export interface Units {
  speed: SpeedUnit;
  weight: WeightUnit;
  torque: TorqueUnit;
  length: LengthUnit;
}

export interface AppSettings {
  units: Units;
  voltsPerCell: number;
  /** A system color name from ACCENT_COLORS. */
  accentColor: string;
  /** The car screen's sections and the rows in each. */
  carLayout: LayoutSection[];
  /** The values people added, deleted ones included. Part of the garage, not a preference. */
  customFields: CustomField[];
  /** Up to MAX_GARAGE_STATS stats shown on each garage card, in order. */
  garageStats: GarageStat[];
  coverPhoto: CoverPhotoMode;
  photoQuality: PhotoQuality;
}

/**
 * Accent colors to pick from: iOS system colors in dark mode, except pink. The
 * system pink is hard to tell from red.
 */
export const ACCENT_COLORS: readonly { name: string; label: string; hex: string }[] = [
  { name: 'blue', label: 'Blue', hex: '#0A84FF' },
  { name: 'orange', label: 'Orange', hex: '#FF9F0A' },
  { name: 'red', label: 'Red', hex: '#FF453A' },
  { name: 'green', label: 'Green', hex: '#30D158' },
  { name: 'teal', label: 'Teal', hex: '#40CBE0' },
  { name: 'indigo', label: 'Indigo', hex: '#5E5CE6' },
  { name: 'purple', label: 'Purple', hex: '#BF5AF2' },
  { name: 'pink', label: 'Pink', hex: '#FF6EB4' },
  { name: 'yellow', label: 'Yellow', hex: '#FFD60A' },
];

/** Longest side, in pixels, for new photos. */
export const PHOTO_QUALITY_PX: Record<PhotoQuality, number> = {
  smaller: 1280,
  standard: 2048,
  best: 4096,
};

export const GARAGE_STATS: readonly GarageStat[] = [
  'top_speed',
  'voltage',
  'best_speed',
  'motor_kv',
  'fdr',
  'rollout',
  'motor_rpm',
  'weight',
];

/** Full labels for the Garage stats checklist. */
export const GARAGE_STAT_LABELS: Record<GarageStat, string> = {
  top_speed: 'Calculated top speed',
  voltage: 'Voltage',
  best_speed: 'Best measured speed',
  motor_kv: 'Motor kV',
  fdr: 'Final drive ratio',
  rollout: 'Rollout',
  motor_rpm: 'Motor RPM',
  weight: 'Weight',
};

/** Shorter labels for the Settings row summary. */
export const GARAGE_STAT_SUMMARY_LABELS: Record<GarageStat, string> = {
  top_speed: 'Top speed',
  voltage: 'Voltage',
  best_speed: 'Best measured speed',
  motor_kv: 'Motor kV',
  fdr: 'Final drive ratio',
  rollout: 'Rollout',
  motor_rpm: 'Motor RPM',
  weight: 'Weight',
};

export const MIN_VOLTS_PER_CELL = 1;
export const MAX_VOLTS_PER_CELL = 10;

/** Parse a typed volts-per-cell value; null when it is not a number from 1 to 10. */
export function parseVoltsPerCellInput(input: string): number | null {
  const trimmed = input.trim();

  if (trimmed === '') {
    return null;
  }

  const value = Number(trimmed);

  if (
    !Number.isFinite(value) ||
    value < MIN_VOLTS_PER_CELL ||
    value > MAX_VOLTS_PER_CELL
  ) {
    return null;
  }

  return value;
}

export const DEFAULT_SETTINGS: AppSettings = {
  units: { speed: 'mph', weight: 'lb', torque: 'oz-in', length: 'mm' },
  voltsPerCell: 3.7,
  accentColor: 'blue',
  carLayout: completeLayout(null),
  customFields: [],
  garageStats: ['top_speed', 'voltage', 'motor_kv', 'fdr'],
  coverPhoto: 'first',
  photoQuality: 'standard',
};

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function pickList<T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T[]
): T[] {
  if (value === null) {
    return [...fallback];
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (!Array.isArray(parsed)) {
      return [...fallback];
    }

    const list = parsed.filter(
      (item, index): item is T =>
        typeof item === 'string' &&
        (allowed as readonly string[]).includes(item) &&
        parsed.indexOf(item) === index
    );

    return list;
  } catch {
    return [...fallback];
  }
}

/** Every setting, from prefs with defaults filled in. Bad stored values fall back. */
export function readSettings(db: Db): AppSettings {
  const volts = Number(getPref(db, 'volts_per_cell'));
  const customFields = allCustomFields(db);

  return {
    units: {
      speed: pick(getPref(db, 'unit_speed'), SPEED_UNITS, DEFAULT_SETTINGS.units.speed),
      weight: pick(getPref(db, 'unit_weight'), WEIGHT_UNITS, DEFAULT_SETTINGS.units.weight),
      torque: pick(getPref(db, 'unit_torque'), TORQUE_UNITS, DEFAULT_SETTINGS.units.torque),
      length: pick(getPref(db, 'unit_length'), LENGTH_UNITS, DEFAULT_SETTINGS.units.length),
    },
    voltsPerCell:
      getPref(db, 'volts_per_cell') !== null && Number.isFinite(volts) && volts > 0 && volts <= 10
        ? volts
        : DEFAULT_SETTINGS.voltsPerCell,
    accentColor: pick(
      getPref(db, 'accent_color'),
      ACCENT_COLORS.map((color) => color.name),
      DEFAULT_SETTINGS.accentColor
    ),
    carLayout: parseLayout(
      getPref(db, 'car_layout'),
      getPref(db, 'section_order'),
      customFields
        .filter((field) => field.deleted_at === null)
        .map((field) => ({ key: customKey(field.id), section: field.section }))
    ),
    customFields,
    garageStats: pickList(getPref(db, 'garage_stats'), GARAGE_STATS, DEFAULT_SETTINGS.garageStats),
    coverPhoto: pick(getPref(db, 'cover_photo'), ['first', 'daily'], DEFAULT_SETTINGS.coverPhoto),
    photoQuality: pick(
      getPref(db, 'photo_quality'),
      ['smaller', 'standard', 'best'],
      DEFAULT_SETTINGS.photoQuality
    ),
  };
}

/** Save one setting. Lists are stored as JSON. Pass null to go back to the default. */
export function writeSetting(db: Db, key: PrefKey, value: string | number | string[] | null): void {
  if (value === null) {
    setPref(db, key, null);
  } else if (Array.isArray(value)) {
    setPref(db, key, JSON.stringify(value));
  } else {
    setPref(db, key, String(value));
  }
}

/** The settings in effect now. Read it during render; the store keeps it current. */
export const activeSettings: AppSettings = structuredCloneSettings(DEFAULT_SETTINGS);

/** Units screens show right now: the same object as `activeSettings.units`. */
export const DISPLAY_UNITS: Units = activeSettings.units;

/** Copy `next` into `activeSettings` in place, so `DISPLAY_UNITS` stays the same object. */
export function applySettings(next: AppSettings): void {
  Object.assign(activeSettings.units, next.units);
  activeSettings.voltsPerCell = next.voltsPerCell;
  activeSettings.accentColor = next.accentColor;
  activeSettings.carLayout = next.carLayout;
  activeSettings.customFields = next.customFields;
  setCustomFields(next.customFields);
  activeSettings.garageStats = [...next.garageStats];
  activeSettings.coverPhoto = next.coverPhoto;
  activeSettings.photoQuality = next.photoQuality;
}

export function activeVoltsPerCell(): number {
  return activeSettings.voltsPerCell;
}

/** The accent color's hex value. */
export function accentHex(settings: AppSettings = activeSettings): string {
  return (
    ACCENT_COLORS.find((color) => color.name === settings.accentColor)?.hex ?? ACCENT_COLORS[0].hex
  );
}

function structuredCloneSettings(settings: AppSettings): AppSettings {
  return {
    ...settings,
    units: { ...settings.units },
    carLayout: completeLayout(settings.carLayout),
    garageStats: [...settings.garageStats],
  };
}
