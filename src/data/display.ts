/**
 * How stored field values look on screen.
 *
 * The database stores canonical units (weight in g, speed in km/h, length in
 * mm), but screens show the units chosen in Settings (`DISPLAY_UNITS`). Voltages
 * and top speeds use each car's own volts per cell.
 */
import { formatDay } from './dates';
import { DEFAULT_VOLTS_PER_CELL, calcForCar, carVoltsPerCell } from './calc';
import { customInfo, getField, isCustomKey, parseNumber } from './fields';
import type { CalculatedKey } from './layout';
import type { ServoRating } from './servos';
import { DISPLAY_UNITS, activeSettings, type GarageStat } from './settings';
import {
  LENGTH_PLACES,
  formatCells,
  formatWeight,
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

/** One of the rows worked out from the other fields. */
export interface CalculatedRow {
  key: CalculatedKey;
  label: string;
  value: string;
  unit?: string;
}

const FIELD_LABELS: Record<string, string> = {
  weight_g: 'Weight',
  motor: 'Motor',
  // Merged into the motor in 0.2.1; older history still names it.
  motor_size: 'Motor size',
  motor_kv: 'Motor kV',
  motor_peak_w: 'Peak motor power',
  motor_cont_w: 'Continuous motor power',
  esc_id: 'ESC',
  battery_mah: 'Battery capacity',
  cells: 'Cell count',
  volts_per_cell: 'Volts per cell',
  receiver: 'Receiver',
  servo_id: 'Steering servo',
  pinion: 'Pinion',
  spur: 'Spur',
  trans_ratio: 'Transmission ratio',
  pitch: 'Pitch',
  tire_od_mm: 'Tire diameter',
  best_speed_kmh: 'Best measured speed',
  best_speed_date: 'Date',
  notes: 'Notes',
};

const FIELD_HINTS: Record<string, string> = {
  weight_g: 'The car ready to run, with a battery.',
  motor: 'The motor model and size.',
  motor_kv: 'kV is the motor speed for each volt.',
  motor_peak_w: "The most the motor can put out, from the maker's specs.",
  motor_cont_w: 'What the motor can put out without a break.',
  battery_mah: 'The capacity of the pack you run.',
  cells: 'The total cell count, so two 3S packs in series is 6S.',
  receiver: 'The receiver model.',
  trans_ratio: "Internal gear ratio of the transmission, listed in the car's manual.",
  pitch: 'For example 32P, 48P or Mod 1.',
  tire_od_mm: 'Measured across the outside of the tire.',
  best_speed_kmh: 'Your best run, as measured.',
  best_speed_date: 'The day you set it.',
};

/** Power to weight in the weight unit chosen in Settings: per pound for lb and oz, per kilogram otherwise. */
function powerToWeight(wattsPerKg: number | null): { value: string; unit: string } | null {
  if (wattsPerKg === null) {
    return null;
  }

  const perPound = DISPLAY_UNITS.weight === 'lb' || DISPLAY_UNITS.weight === 'oz';

  return perPound
    ? { value: withCommas(wattsPerKg * KG_PER_LB), unit: 'W/lb' }
    : { value: withCommas(wattsPerKg), unit: 'W/kg' };
}

const KG_PER_LB = 0.45359237;

/** Fixed decimals, so weights and speeds always show their one decimal place. */
function withDecimals(value: number, places: number): string {
  return value.toFixed(places);
}

/** Up to `places` decimals, with trailing zeros removed ("2.850" → "2.85"). */
function trimmed(value: number, places: number): string {
  const text = value.toFixed(places);

  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

/** A whole number with commas ("45,510"). */
function withCommas(value: number): string {
  return value.toFixed(0).replace(/\B(?=(\d{3})+$)/g, ',');
}

function formatDate(raw: string): string {
  const time = Date.parse(raw);

  if (!Number.isFinite(time)) {
    return raw;
  }

  const date = new Date(time);

  return formatDay(date, 'UTC');
}

/** Label for a field key, in sentence case. */
export function fieldLabel(fieldKey: string): string {
  return (
    FIELD_LABELS[fieldKey] ??
    (isCustomKey(fieldKey) ? (customInfo(fieldKey)?.name ?? 'Custom value') : fieldKey)
  );
}

/** Rows that are always on the car screen, with the value used while they're empty. */
const ALWAYS_SHOWN: Record<string, string> = {
  volts_per_cell: String(DEFAULT_VOLTS_PER_CELL),
};

/** Whether the row shows even when it's empty and the car isn't being edited. */
export function alwaysShown(fieldKey: string): boolean {
  return fieldKey in ALWAYS_SHOWN;
}

/** What an empty value's row shows: the default it uses, or undefined for "Not set". */
export function emptyValueText(fieldKey: string): string | undefined {
  return ALWAYS_SHOWN[fieldKey];
}

/** A short hint for fields that aren't obvious, or undefined. */
export function fieldHint(fieldKey: string): string | undefined {
  return FIELD_HINTS[fieldKey];
}

/**
 * Turn one stored value into what the screen shows, converted to the display
 * units. Values that can't be parsed are shown as they were stored. The car's
 * other values give a cell count its voltage.
 */
export function formatFieldValue(
  fieldKey: string,
  storedValue: string | null | undefined,
  carValues?: Record<string, string | undefined> | null
): FormattedFieldValue {
  const raw = (storedValue ?? '').trim();

  if (raw === '') {
    return { value: '' };
  }

  const field = getField(fieldKey);

  if (!field) {
    return { value: raw };
  }

  if (field.kind === 'custom') {
    return { value: raw, unit: customInfo(fieldKey)?.unit ?? undefined };
  }

  switch (fieldKey) {
    case 'cells': {
      const cells = parseNumber(raw);

      if (cells === null) {
        return { value: raw };
      }

      const formatted = formatCells(cells, carVoltsPerCell(carValues));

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
        : { value: formatWeight(pounds, DISPLAY_UNITS.weight), unit: DISPLAY_UNITS.weight };
    }
    case 'tire_od_mm': {
      const length = lengthFromMm(parseNumber(raw), DISPLAY_UNITS.length);

      return length === null
        ? { value: raw }
        : { value: trimmed(length, LENGTH_PLACES), unit: DISPLAY_UNITS.length };
    }
    case 'best_speed_kmh': {
      const speed = speedFromKmh(parseNumber(raw), DISPLAY_UNITS.speed);

      return speed === null
        ? { value: raw }
        : { value: withDecimals(speed, 1), unit: DISPLAY_UNITS.speed };
    }
    case 'motor_peak_w':
    case 'motor_cont_w': {
      const watts = parseNumber(raw);

      return watts === null ? { value: raw } : { value: withCommas(watts), unit: 'W' };
    }
    case 'volts_per_cell': {
      const volts = parseNumber(raw);

      return volts === null ? { value: raw } : { value: trimmed(volts, 2), unit: 'V' };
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

/** The values that can be worked out from a car's other values. */
export function calculatedRows(
  values: Record<string, string | undefined> | null | undefined
): CalculatedRow[] {
  const calculation = calcForCar(values);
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

  if (calculation.motorRpm !== null) {
    rows.push({ key: 'motor_rpm', label: 'Motor RPM', value: withCommas(calculation.motorRpm) });
  }

  const topSpeed = speedFromKmh(calculation.topSpeedKmh, DISPLAY_UNITS.speed);

  if (topSpeed !== null) {
    rows.push({
      key: 'top_speed',
      label: 'Calc. top speed',
      value: withDecimals(topSpeed, 1),
      unit: DISPLAY_UNITS.speed,
    });
  }

  const power = powerToWeight(calculation.wattsPerKg);

  if (power !== null) {
    rows.push({ key: 'power_to_weight', label: 'Power to weight', ...power });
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

/** The calculated top speed, if the car has every value it needs. */
export function topSpeedStat(values: Record<string, string | undefined>): CarStat | null {
  const { topSpeedKmh } = calcForCar(values);
  const speed = speedFromKmh(topSpeedKmh, DISPLAY_UNITS.speed);

  return speed === null
    ? null
    : {
        key: 'top_speed',
        label: 'Calc. speed',
        value: withDecimals(speed, 1),
        unit: DISPLAY_UNITS.speed,
      };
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
  const calculation = calcForCar(source);

  for (const stat of activeSettings.garageStats) {
    switch (stat) {
      case 'top_speed': {
        const speed = topSpeedStat(source);

        if (speed) {
          stats.push(speed);
        }
        break;
      }
      case 'voltage': {
        const formatted = formatCells(parseNumber(source.cells), carVoltsPerCell(source));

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
      case 'motor_rpm': {
        if (calculation.motorRpm !== null) {
          stats.push({ key: stat, label: 'Motor RPM', value: withCommas(calculation.motorRpm) });
        }
        break;
      }
      case 'power_to_weight': {
        const power = powerToWeight(calculation.wattsPerKg);

        if (power !== null) {
          stats.push({ key: stat, label: 'Power', ...power });
        }
        break;
      }
      case 'weight': {
        const weight = weightFromGrams(parseNumber(source.weight_g), DISPLAY_UNITS.weight);

        if (weight !== null) {
          stats.push({
            key: stat,
            label: 'Weight',
            value: formatWeight(weight, DISPLAY_UNITS.weight),
            unit: DISPLAY_UNITS.weight,
          });
        }
        break;
      }
    }
  }

  return stats;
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

/** What a servo does at its highest voltage, as one car-screen row. */
export function servoSpecs(
  ratings: readonly ServoRating[]
): { label: string; value: string } | null {
  if (ratings.length === 0) {
    return null;
  }

  const best = ratings.reduce((top, rating) => (rating.voltage > top.voltage ? rating : top));
  const speed = best.speed_s60 !== null;
  const torque = best.torque_kgcm !== null;

  if (!speed && !torque) {
    return null;
  }

  return {
    label: speed && torque ? 'Speed and torque' : speed ? 'Speed' : 'Torque',
    value: formatServoRating(best).value,
  };
}
