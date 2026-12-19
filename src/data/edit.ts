/**
 * Editing logic for car fields: display text to canonical stored text, stored
 * text back to prefilled display text, validation and change detection.
 *
 * Screens only call these helpers, plus `car-edit.ts` to save. The database still stores canonical units
 * (weight in grams, speed in km/h, length in mm), while number inputs use the
 * display units from `DISPLAY_UNITS`.
 */
import { DISPLAY_UNITS } from './display';
import {
  DEFAULT_VOLTS_PER_CELL,
  MAX_VOLTS_PER_CELL,
  MIN_VOLTS_PER_CELL,
} from './calc';
import {
  MAX_NOTES_LENGTH,
  customInfo,
  getField,
  parseNumber,
} from './fields';
import { typedNumber } from './typed-number';
import {
  LENGTH_PLACES,
  formatWeight,
  lengthFromMm,
  lengthToMm,
  speedFromKmh,
  speedToKmh,
  weightFromGrams,
  weightToGrams,
} from './units';

export const PITCH_OPTIONS = [
  '32P',
  '48P',
  '64P',
  'Mod 0.5',
  'Mod 0.8',
  'Mod 1',
  'Mod 1.5',
] as const;

export type PitchOption = (typeof PITCH_OPTIONS)[number];

export const CUSTOM_PITCH = 'Custom';

export const CELLS_MIN = 1;
export const CELLS_MAX = 12;
/** The first tap on an empty cell count's stepper. */
export const DEFAULT_CELLS = 3;

/** Pinion and spur are positive integers with no editor maximum; row steppers cap at 200. */
export const TEETH_MIN = 1;
export const TEETH_MAX = 200;

/** The volts per cell stepper goes 0.05 V at a time, from 3.00 to 4.35 V. */
const VOLTS_STEPS_PER_VOLT = 20;
const VOLTS_STEP_MIN = 60;
const VOLTS_STEP_MAX = 87;

/** The date sits on its own row under the best measured speed. */
export const BEST_SPEED_DATE_KEY = 'best_speed_date';

/** The unit shown at the trailing edge of a number input. */
export function unitForField(fieldKey: string): string | undefined {
  switch (fieldKey) {
    case 'weight_g':
      return DISPLAY_UNITS.weight;
    case 'motor_kv':
      return 'kV';
    case 'battery_mah':
      return 'mAh';
    case 'volts_per_cell':
      return 'V';
    case 'motor_peak_w':
    case 'motor_cont_w':
      return 'W';
    case 'pinion':
    case 'spur':
      return 'T';
    case 'tire_od_mm':
      return DISPLAY_UNITS.length;
    case 'best_speed_kmh':
      return DISPLAY_UNITS.speed;
    default:
      return customInfo(fieldKey)?.unit ?? undefined;
  }
}

/* -------------------------------------------------------------------------- */
/* Number helpers                                                             */
/* -------------------------------------------------------------------------- */

const INTEGER_INPUT = /^\d+$/;

function parsePositiveDecimal(input: string): number | null {
  const value = typedNumber(input);

  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

function parsePositiveInteger(input: string): number | null {
  const text = input.trim();

  if (!INTEGER_INPUT.test(text)) {
    return null;
  }

  const value = Number(text);

  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function round(value: number, places: number): number {
  const factor = 10 ** places;

  return Math.round(value * factor) / factor;
}

/** Up to `places` decimals, with trailing zeros and a trailing dot removed. */
function trimmed(value: number, places: number): string {
  const text = round(value, places).toFixed(places);

  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

/* -------------------------------------------------------------------------- */
/* Dates                                                                      */
/* -------------------------------------------------------------------------- */

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** Storage format for `best_speed_date`: `YYYY-MM-DD` in the local calendar. */
export function formatDateValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Validate and normalise a `YYYY-MM-DD` date string, or return null. */
export function parseDateInput(input: string | null | undefined): string | null {
  const text = (input ?? '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(year, month - 1, day);
  date.setFullYear(year);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function parseStoredDate(stored: string | null | undefined): Date | null {
  const normalised = parseDateInput(stored);

  if (normalised === null) {
    return null;
  }

  const [year, month, day] = normalised.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setFullYear(year);

  return date;
}

export function todayDateString(now: Date = new Date()): string {
  return formatDateValue(now);
}

/** Stored date if valid, otherwise today as a local Date for the date picker. */
export function initialDateObject(
  stored: string | null | undefined,
  now: Date = new Date()
): Date {
  return parseStoredDate(stored) ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/* -------------------------------------------------------------------------- */
/* Text and number fields                                                     */
/* -------------------------------------------------------------------------- */

function formatStoredForDisplay(fieldKey: string, raw: string): string {
  const value = parseNumber(raw);

  if (value === null) {
    return raw;
  }

  switch (fieldKey) {
    case 'weight_g': {
      const display = weightFromGrams(value, DISPLAY_UNITS.weight);
      return display === null ? raw : formatWeight(display, DISPLAY_UNITS.weight);
    }
    case 'best_speed_kmh': {
      const display = speedFromKmh(value, DISPLAY_UNITS.speed);
      return display === null ? raw : display.toFixed(1);
    }
    case 'tire_od_mm': {
      const display = lengthFromMm(value, DISPLAY_UNITS.length);
      return display === null ? raw : trimmed(display, LENGTH_PLACES);
    }
    case 'motor_kv':
    case 'battery_mah':
    case 'motor_peak_w':
    case 'motor_cont_w':
      return trimmed(value, 1);
    case 'pinion':
    case 'spur':
    case 'cells':
      return trimmed(value, 0);
    case 'trans_ratio':
      return trimmed(value, 3);
    case 'volts_per_cell':
      return trimmed(value, 2);
    default:
      return raw;
  }
}

/** Prefilled input text for a field, in its display unit. */
export function initialFieldInput(fieldKey: string, stored: string | null | undefined): string {
  const raw = (stored ?? '').trim();

  if (raw === '') {
    return '';
  }

  const field = getField(fieldKey);

  if (!field) {
    return raw;
  }

  if (fieldKey === BEST_SPEED_DATE_KEY) {
    return parseDateInput(raw) ?? raw;
  }

  if (field.kind === 'text' || field.kind === 'pitch' || field.kind === 'ref') {
    return raw;
  }

  if (field.kind === 'cells') {
    return formatStoredForDisplay(fieldKey, raw);
  }

  if (field.kind === 'number' || field.kind === 'integer') {
    return formatStoredForDisplay(fieldKey, raw);
  }

  return raw;
}

/**
 * Parse one field's display text into its canonical stored string, or null when
 * the input is empty or invalid. Number fields use the display units; numbers
 * must be positive, with a point or a comma as the decimal sign.
 */
export function parseFieldInput(fieldKey: string, input: string): string | null {
  const field = getField(fieldKey);

  if (!field) {
    return null;
  }

  const text = input.trim();

  if (fieldKey === BEST_SPEED_DATE_KEY) {
    return parseDateInput(text);
  }

  if (text === '') {
    return null;
  }

  switch (field.kind) {
    case 'text':
    case 'custom':
      return fieldKey === 'notes' ? text.slice(0, MAX_NOTES_LENGTH).trim() : text;
    case 'integer': {
      const value = parsePositiveInteger(text);

      return value === null ? null : String(value);
    }
    case 'number': {
      const value = parsePositiveDecimal(text);

      if (value === null) {
        return null;
      }

      switch (fieldKey) {
        case 'weight_g': {
          const grams = weightToGrams(value, DISPLAY_UNITS.weight);

          return grams === null ? null : String(Math.round(grams));
        }
        case 'best_speed_kmh': {
          const kmh = speedToKmh(value, DISPLAY_UNITS.speed);

          return kmh === null ? null : trimmed(kmh, 2);
        }
        case 'tire_od_mm': {
          const mm = lengthToMm(value, DISPLAY_UNITS.length);

          return mm === null ? null : trimmed(mm, 2);
        }
        case 'volts_per_cell':
          return value < MIN_VOLTS_PER_CELL || value > MAX_VOLTS_PER_CELL
            ? null
            : trimmed(value, 2);
        default:
          return trimmed(value, 4);
      }
    }
    case 'cells': {
      const value = parsePositiveInteger(text);

      if (value === null || value < CELLS_MIN || value > CELLS_MAX) {
        return null;
      }

      return String(value);
    }
    case 'pitch':
      return text;
    case 'ref':
    default:
      return null;
  }
}

export interface FieldEvaluation {
  valid: boolean;
  changed: boolean;
  value: string | null;
}

/** Whether a text/number field input can be saved and differs from what is stored. */
export function evaluateFieldInput(
  fieldKey: string,
  stored: string | null | undefined,
  input: string
): FieldEvaluation {
  const value = parseFieldInput(fieldKey, input);

  if (value === null) {
    return { valid: false, changed: false, value: null };
  }

  const initial = initialFieldInput(fieldKey, stored);
  const baseline = parseFieldInput(fieldKey, initial) ?? ((stored ?? '').trim() || null);

  return { valid: true, changed: value !== baseline, value };
}

/* -------------------------------------------------------------------------- */
/* Cells                                                                      */
/* -------------------------------------------------------------------------- */

export function storedCells(stored: string | null | undefined): number | null {
  const raw = (stored ?? '').trim();

  if (raw === '') {
    return null;
  }

  const value = parseNumber(raw);

  if (
    value === null ||
    !Number.isInteger(value) ||
    value < CELLS_MIN ||
    value > CELLS_MAX
  ) {
    return null;
  }

  return value;
}

/* -------------------------------------------------------------------------- */
/* Inline row steppers                                                        */
/* -------------------------------------------------------------------------- */

export interface StepFieldInfo {
  value: number;
  min: number;
  max: number;
}

/** Current number and bounds for a field that has − / + controls on its row. */
export function stepFieldInfo(
  fieldKey: string,
  stored: string | null | undefined
): StepFieldInfo | null {
  if (fieldKey === 'cells') {
    const value = storedCells(stored);

    return value === null
      ? null
      : { value, min: CELLS_MIN, max: CELLS_MAX };
  }

  if (fieldKey === 'volts_per_cell') {
    // Counted in steps, so the stepper can move 0.05 V. A car without a value starts at the default.
    const volts = parsePositiveDecimal((stored ?? '').trim()) ?? DEFAULT_VOLTS_PER_CELL;
    const steps = Math.round(volts * VOLTS_STEPS_PER_VOLT);

    return {
      value: Math.min(VOLTS_STEP_MAX, Math.max(VOLTS_STEP_MIN, steps)),
      min: VOLTS_STEP_MIN,
      max: VOLTS_STEP_MAX,
    };
  }

  if (fieldKey === 'pinion' || fieldKey === 'spur') {
    const value = parsePositiveInteger((stored ?? '').trim());

    return value === null
      ? null
      : { value, min: TEETH_MIN, max: TEETH_MAX };
  }

  return null;
}

/**
 * Step a field's stored value by `delta`, validating it the same way the editor
 * does. Returns the new stored string, or null when the field has no step
 * controls, the stored value is missing/invalid, or the result is out of range.
 */
export function stepFieldValue(
  fieldKey: string,
  stored: string | null | undefined,
  delta: number
): string | null {
  if (!Number.isSafeInteger(delta)) {
    return null;
  }

  const info = stepFieldInfo(fieldKey, stored);

  if (info === null) {
    return null;
  }

  const next = info.value + delta;

  if (next < info.min || next > info.max) {
    return null;
  }

  return parseFieldInput(
    fieldKey,
    fieldKey === 'volts_per_cell' ? (next / VOLTS_STEPS_PER_VOLT).toFixed(2) : String(next)
  );
}

/* -------------------------------------------------------------------------- */
/* Pitch                                                                      */
/* -------------------------------------------------------------------------- */

export interface PitchSelection {
  option: PitchOption | typeof CUSTOM_PITCH | '';
  custom: string;
}

/** The picker's choice for a stored pitch; an empty option means none. */
export function pitchSelection(stored: string | null | undefined): PitchSelection {
  const raw = (stored ?? '').trim();

  if (raw === '') {
    return { option: '', custom: '' };
  }

  if ((PITCH_OPTIONS as readonly string[]).includes(raw)) {
    return { option: raw as PitchOption, custom: '' };
  }

  return { option: CUSTOM_PITCH, custom: raw };
}

/* -------------------------------------------------------------------------- */
/* Car name                                                                   */
/* -------------------------------------------------------------------------- */

/** Empty or whitespace-only names can't be saved; an unchanged name is disabled too. */
export function evaluateRename(currentName: string, input: string): FieldEvaluation {
  const value = input.trim();

  if (value === '') {
    return { valid: false, changed: false, value: null };
  }

  return { valid: true, changed: value !== currentName.trim(), value };
}
