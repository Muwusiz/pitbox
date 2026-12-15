/**
 * How stored field values look on screen.
 *
 * The database stores canonical units (weight in g, speed in km/h, length in
 * mm), but screens show the units chosen in Settings (`DISPLAY_UNITS`) and use
 * the volts-per-cell setting for voltages and top speed.
 */
import { DEFAULT_VOLTS_PER_CELL, calcForCar } from './calc';
import { fieldsInSection, getField, parseNumber, type FieldSection } from './fields';
import type { ServoRating } from './servos';
import { DISPLAY_UNITS, activeSettings, activeVoltsPerCell, type GarageStat } from './settings';
import {
  formatCells,
  lengthFromMm,
  speedFromKmh,
  torqueFromKgCm,
  weightFromGrams,
} from './units';

export { DEFAULT_VOLTS_PER_CELL };

/** The units chosen in Settings, kept current by the store. */
export { DISPLAY_UNITS };


export interface FormattedFieldValue {
  /** The number or text as shown. Empty when there is nothing to show. */
  value: string;
  /** The unit, shown in secondary color next to the value. */
  unit?: string;
  /** A second secondary line, for example a pack's voltage. */
  detail?: string;
}

/** A filled-in field as one label-value row. */
export interface FieldRow extends FormattedFieldValue {
  key: string;
  label: string;
}

/** One of the Performance rows worked out from the other fields. */
export interface CalculatedRow {
  key: 'fdr' | 'rollout' | 'top_speed';
  label: string;
  value: string;
  unit?: string;
}

export interface FieldSectionInfo {
  key: FieldSection;
  title: string;
}

/** Sections in the order the car screen shows them. */
export const FIELD_SECTIONS: readonly FieldSectionInfo[] = [
  { key: 'car', title: 'Car' },
  { key: 'electronics', title: 'Electronics' },
  { key: 'servo', title: 'Servo' },
  { key: 'gearing', title: 'Gearing' },
  { key: 'performance', title: 'Performance' },
];

const FIELD_LABELS: Record<string, string> = {
  weight_g: 'Weight',
  motor: 'Motor',
  motor_size: 'Motor size',
  motor_kv: 'Motor kV',
  esc_id: 'ESC',
  battery_mah: 'Battery capacity',
  cells: 'Cell count',
  receiver: 'Receiver',
  servo_id: 'Steering servo',
  pinion: 'Pinion',
  spur: 'Spur',
  trans_ratio: 'Transmission ratio',
  pitch: 'Pitch',
  tire_od_mm: 'Tire diameter',
  best_speed_kmh: 'Best measured speed',
  best_speed_date: 'Date',
};

const FIELD_HINTS: Record<string, string> = {
  weight_g: 'The car ready to run, with a battery.',
  motor: 'The motor model name or number.',
  motor_size: 'The can size, for example 4274.',
  motor_kv: 'kV is the motor speed for each volt.',
  battery_mah: 'The capacity of the pack you run.',
  cells: 'The total cell count, so two 3S packs in series is 6S.',
  receiver: 'The receiver model.',
  trans_ratio: "Internal gear ratio of the transmission, listed in the car's manual.",
  pitch: 'For example 32P, 48P or Mod 1.',
  tire_od_mm: 'Measured across the outside of the tire.',
  best_speed_kmh: 'Your best run, as measured.',
  best_speed_date: 'The day you set it.',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Fixed decimals, so weights and speeds always show their one decimal place. */
function withDecimals(value: number, places: number): string {
  return value.toFixed(places);
}

/** Up to `places` decimals, with trailing zeros removed ("2.850" → "2.85"). */
function trimmed(value: number, places: number): string {
  const text = value.toFixed(places);

  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

function formatDate(raw: string): string {
  const time = Date.parse(raw);

  if (!Number.isFinite(time)) {
    return raw;
  }

  const date = new Date(time);

  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** Label for a field key, in sentence case. */
/** The car screen's sections in the order chosen in Settings. */
export function orderedSections(): FieldSectionInfo[] {
  const order = activeSettings.sectionOrder;

  return [...FIELD_SECTIONS].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
}

export function fieldLabel(fieldKey: string): string {
  return FIELD_LABELS[fieldKey] ?? fieldKey;
}

/** A short hint for fields that aren't obvious, or undefined. */
export function fieldHint(fieldKey: string): string | undefined {
  return FIELD_HINTS[fieldKey];
}

/**
 * Turn one stored value into what the screen shows, converted to the display
 * units. Values that can't be parsed are shown as they were stored.
 */
export function formatFieldValue(
  fieldKey: string,
  storedValue: string | null | undefined
): FormattedFieldValue {
  const raw = (storedValue ?? '').trim();

  if (raw === '') {
    return { value: '' };
  }

  const field = getField(fieldKey);

  if (!field) {
    return { value: raw };
  }

  switch (fieldKey) {
    case 'cells': {
      const cells = parseNumber(raw);

      if (cells === null) {
        return { value: raw };
      }

      const formatted = formatCells(cells, activeVoltsPerCell());

      return formatted.voltage
        ? { value: formatted.label, detail: formatted.voltage }
        : { value: formatted.label };
    }
    case 'best_speed_date':
      return { value: formatDate(raw) };
    case 'weight_g': {
      const pounds = weightFromGrams(parseNumber(raw), DISPLAY_UNITS.weight);

      return pounds === null
        ? { value: raw }
        : { value: withDecimals(pounds, 1), unit: DISPLAY_UNITS.weight };
    }
    case 'tire_od_mm': {
      const length = lengthFromMm(parseNumber(raw), DISPLAY_UNITS.length);

      return length === null
        ? { value: raw }
        : { value: trimmed(length, 1), unit: DISPLAY_UNITS.length };
    }
    case 'best_speed_kmh': {
      const speed = speedFromKmh(parseNumber(raw), DISPLAY_UNITS.speed);

      return speed === null
        ? { value: raw }
        : { value: withDecimals(speed, 1), unit: DISPLAY_UNITS.speed };
    }
    case 'motor_kv': {
      const kv = parseNumber(raw);

      return kv === null ? { value: raw } : { value: trimmed(kv, 1), unit: 'kV' };
    }
    case 'battery_mah': {
      const capacity = parseNumber(raw);

      return capacity === null ? { value: raw } : { value: trimmed(capacity, 1), unit: 'mAh' };
    }
    case 'pinion':
    case 'spur': {
      const teeth = parseNumber(raw);

      return teeth === null ? { value: raw } : { value: trimmed(teeth, 0), unit: 'T' };
    }
    case 'trans_ratio': {
      const ratio = parseNumber(raw);

      return ratio === null ? { value: raw } : { value: trimmed(ratio, 3) };
    }
    default:
      // Text fields and pitches ("32P", "Mod 1") show exactly as stored.
      return { value: raw };
  }
}

/** The Performance rows that can be worked out from a car's values. */
export function calculatedRows(
  values: Record<string, string | undefined> | null | undefined
): CalculatedRow[] {
  const calculation = calcForCar(values, activeVoltsPerCell());
  const rows: CalculatedRow[] = [];

  if (calculation.fdr !== null) {
    rows.push({ key: 'fdr', label: 'Final drive ratio', value: trimmed(calculation.fdr, 3) });
  }

  const rollout = lengthFromMm(calculation.rolloutMm, DISPLAY_UNITS.length);

  if (rollout !== null) {
    rows.push({
      key: 'rollout',
      label: 'Rollout',
      value: withDecimals(rollout, DISPLAY_UNITS.length === 'in' ? 2 : 1),
      unit: DISPLAY_UNITS.length,
    });
  }

  const topSpeed = speedFromKmh(calculation.topSpeedKmh, DISPLAY_UNITS.speed);

  if (topSpeed !== null) {
    rows.push({
      key: 'top_speed',
      label: 'Top speed',
      value: withDecimals(topSpeed, 1),
      unit: DISPLAY_UNITS.speed,
    });
  }

  return rows;
}

/** One figure on a garage card: the value with a short label under it. */
export interface CarStat {
  key: GarageStat;
  label: string;
  value: string;
  unit?: string;
}

/**
 * The garage card stats chosen in Settings, in their chosen order. Stats a car
 * has no value for are skipped.
 */
export function carStats(
  values: Record<string, string | undefined> | null | undefined
): CarStat[] {
  const source = values ?? {};
  const stats: CarStat[] = [];
  const calculation = calcForCar(source, activeVoltsPerCell());

  for (const stat of activeSettings.garageStats) {
    switch (stat) {
      case 'top_speed': {
        const speed = speedFromKmh(calculation.topSpeedKmh, DISPLAY_UNITS.speed);

        if (speed !== null) {
          stats.push({
            key: stat,
            label: 'Calc. speed',
            value: withDecimals(speed, 1),
            unit: DISPLAY_UNITS.speed,
          });
        }
        break;
      }
      case 'voltage': {
        const formatted = formatCells(parseNumber(source.cells), activeVoltsPerCell());

        // The pack voltage sits under the cell count, so it needs no other label.
        if (formatted.label !== '') {
          stats.push({ key: stat, label: formatted.voltage, value: formatted.label });
        }
        break;
      }
      case 'best_speed': {
        const speed = speedFromKmh(parseNumber(source.best_speed_kmh), DISPLAY_UNITS.speed);

        if (speed !== null) {
          stats.push({
            key: stat,
            label: 'Best speed',
            value: withDecimals(speed, 1),
            unit: DISPLAY_UNITS.speed,
          });
        }
        break;
      }
      case 'motor_kv': {
        const kv = parseNumber(source.motor_kv);

        if (kv !== null) {
          stats.push({ key: stat, label: 'Motor', value: trimmed(kv, 1), unit: 'kV' });
        }
        break;
      }
      case 'fdr': {
        if (calculation.fdr !== null) {
          stats.push({ key: stat, label: 'Final drive', value: withDecimals(calculation.fdr, 2) });
        }
        break;
      }
      case 'rollout': {
        const rollout = lengthFromMm(calculation.rolloutMm, DISPLAY_UNITS.length);

        if (rollout !== null) {
          stats.push({
            key: stat,
            label: 'Rollout',
            value: withDecimals(rollout, DISPLAY_UNITS.length === 'in' ? 2 : 1),
            unit: DISPLAY_UNITS.length,
          });
        }
        break;
      }
      case 'weight': {
        const weight = weightFromGrams(parseNumber(source.weight_g), DISPLAY_UNITS.weight);

        if (weight !== null) {
          stats.push({
            key: stat,
            label: 'Weight',
            value: withDecimals(weight, 1),
            unit: DISPLAY_UNITS.weight,
          });
        }
        break;
      }
    }
  }

  return stats;
}

export interface FieldRefLabels {
  esc_id?: string;
  servo_id?: string;
}

/**
 * The filled-in rows of one section. ESC and servo references show the label
 * supplied by the library when the car points at one; deleted parts still
 * render because `getEsc` / `getServo` return them.
 */
export function fieldRows(
  values: Record<string, string | undefined> | null | undefined,
  section: FieldSection,
  refLabels?: FieldRefLabels
): FieldRow[] {
  const source = values ?? {};

  return fieldsInSection(section).flatMap((field) => {
    const stored = source[field.key];

    if (stored === undefined || stored.trim() === '') {
      return [];
    }

    if (field.key === 'esc_id' || field.key === 'servo_id') {
      const label = refLabels?.[field.key]?.trim();

      return label ? [{ key: field.key, label: fieldLabel(field.key), value: label }] : [];
    }

    return [{ key: field.key, label: fieldLabel(field.key), ...formatFieldValue(field.key, stored) }];
  });
}

export interface ServoRatingRow {
  key: string;
  /** The voltage rating, e.g. "6.0 V". */
  label: string;
  /** The speed and torque, e.g. "0.10 s · 278 oz-in". */
  value: string;
}

/** One servo rating as a car-screen row, in the display torque unit. */
export function formatServoRating(rating: ServoRating): { label: string; value: string } {
  const parts: string[] = [];

  if (rating.speed_s60 !== null && Number.isFinite(rating.speed_s60)) {
    parts.push(`${rating.speed_s60.toFixed(2)} s`);
  }

  if (rating.torque_kgcm !== null && Number.isFinite(rating.torque_kgcm)) {
    const torque = torqueFromKgCm(rating.torque_kgcm, DISPLAY_UNITS.torque);

    if (torque !== null) {
      const amount =
        DISPLAY_UNITS.torque === 'oz-in' ? String(Math.round(torque)) : trimmed(torque, 1);

      parts.push(`${amount} ${DISPLAY_UNITS.torque}`);
    }
  }

  const voltage = Number.isFinite(rating.voltage) ? rating.voltage.toFixed(1) : String(rating.voltage);

  return { label: `${voltage} V`, value: parts.join(' · ') };
}

/** Every rating of a servo as car-screen rows, lowest voltage first. */
export function servoRatingRows(ratings: readonly ServoRating[]): ServoRatingRow[] {
  return ratings.map((rating) => ({
    key: `servo-rating-${rating.voltage}`,
    ...formatServoRating(rating),
  }));
}

/** Whether any field in the section has a value, shown or not. */
export function sectionHasValues(
  values: Record<string, string | undefined> | null | undefined,
  section: FieldSection
): boolean {
  const source = values ?? {};

  return fieldsInSection(section).some((field) => {
    const stored = source[field.key];

    return stored !== undefined && stored.trim() !== '';
  });
}
