/**
 * Editing logic for car fields: display text to canonical stored text, stored
 * text back to prefilled display text, validation and change detection.
 *
 * Screens only call these helpers. The database still stores canonical units
 * (weight in grams, speed in km/h, length in mm), while number inputs use the
 * display units from `DISPLAY_UNITS`.
 */
import { DEFAULT_VOLTS_PER_CELL } from './calc';
import { DISPLAY_UNITS } from './display';
import {
  fieldsInSection,
  getField,
  parseNumber,
  type FieldDef,
  type FieldKey,
  type FieldSection,
} from './fields';
import {
  formatCells,
  lengthFromMm,
  lengthToMm,
  speedFromKmh,
  speedToKmh,
  weightFromGrams,
  weightToGrams,
  type CellsLabel,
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
export const DEFAULT_CELLS = 3;

/** Pinion and spur are positive integers with no editor maximum; row steppers cap at 200. */
export const TEETH_MIN = 1;
export const TEETH_MAX = 200;

/** The date part of the best measured speed is edited with the speed itself. */
export const BEST_SPEED_DATE_KEY = 'best_speed_date';

/** Fields that have an editor. ESC and servo arrive with the libraries in M3. */
export type EditFieldKey = Exclude<FieldKey, 'esc_id' | 'servo_id' | 'best_speed_date'>;

export type EditKind = 'text' | 'number' | 'integer' | 'cells' | 'pitch' | 'best_speed';

const NON_EDITABLE_KEYS = new Set<string>(['esc_id', 'servo_id', BEST_SPEED_DATE_KEY]);

export function isEditableFieldKey(key: string): key is EditFieldKey {
  const field = getField(key);

  if (!field || NON_EDITABLE_KEYS.has(key) || field.kind === 'ref' || field.kind === 'date-number') {
    return false;
  }

  return true;
}

/** The control kind an edit sheet uses, or null when the field is not editable in M2. */
export function editKindForField(fieldKey: string): EditKind | null {
  if (!isEditableFieldKey(fieldKey)) {
    return null;
  }

  if (fieldKey === 'best_speed_kmh') {
    return 'best_speed';
  }

  const kind = getField(fieldKey)?.kind;

  switch (kind) {
    case 'text':
      return 'text';
    case 'number':
      return 'number';
    case 'integer':
      return 'integer';
    case 'cells':
      return 'cells';
    case 'pitch':
      return 'pitch';
    default:
      return null;
  }
}

/** Editable fields in registry order, leaving out library references and the date. */
export function editableFieldsInSection(section: FieldSection): FieldDef[] {
  return fieldsInSection(section).filter((field) => isEditableFieldKey(field.key));
}

/**
 * Fields offered under "Add details" that do not have a value yet. Includes
 * the library reference fields (ESC, steering servo) so they can be picked;
 * the normal editor still leaves them out. Electronics also offers the servo
 * while it is empty, because the Servo section is hidden until it has one.
 */
export function emptyEditableFields(
  values: Record<string, string | undefined> | null | undefined,
  section: FieldSection
): FieldDef[] {
  const source = values ?? {};
  const isEmpty = (key: string) => (source[key] ?? '').trim() === '';
  const fields = fieldsInSection(section).filter(
    (field) =>
      (field.kind === 'ref' || isEditableFieldKey(field.key)) && isEmpty(field.key)
  );

  if (section === 'electronics' && isEmpty('servo_id')) {
    const servoField = getField('servo_id');

    if (servoField && !fields.some((field) => field.key === 'servo_id')) {
      fields.push(servoField);
    }
  }

  return fields;
}

/** The editor that owns a car-screen row. The date row edits the best speed. */
export function editorFieldKey(fieldKey: string): string {
  return fieldKey === BEST_SPEED_DATE_KEY ? 'best_speed_kmh' : fieldKey;
}

/** The unit shown at the trailing edge of a number input. */
export function unitForField(fieldKey: string): string | undefined {
  switch (fieldKey) {
    case 'weight_g':
      return DISPLAY_UNITS.weight;
    case 'motor_kv':
      return 'kV';
    case 'battery_mah':
      return 'mAh';
    case 'pinion':
    case 'spur':
      return 'T';
    case 'tire_od_mm':
      return DISPLAY_UNITS.length;
    case 'best_speed_kmh':
      return DISPLAY_UNITS.speed;
    default:
      return undefined;
  }
}

/* -------------------------------------------------------------------------- */
/* Number helpers                                                             */
/* -------------------------------------------------------------------------- */

const DECIMAL_INPUT = /^\d+(?:\.\d+)?$/;
const INTEGER_INPUT = /^\d+$/;

function parsePositiveDecimal(input: string): number | null {
  const text = input.trim();

  if (!DECIMAL_INPUT.test(text)) {
    return null;
  }

  const value = Number(text);

  return Number.isFinite(value) && value > 0 ? value : null;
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

/** Stored date if valid, otherwise today in local storage format. */
export function initialDateString(
  stored: string | null | undefined,
  now: Date = new Date()
): string {
  return parseDateInput(stored) ?? todayDateString(now);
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
      return display === null ? raw : display.toFixed(1);
    }
    case 'best_speed_kmh': {
      const display = speedFromKmh(value, DISPLAY_UNITS.speed);
      return display === null ? raw : display.toFixed(1);
    }
    case 'tire_od_mm': {
      const display = lengthFromMm(value, DISPLAY_UNITS.length);
      return display === null ? raw : trimmed(display, 1);
    }
    case 'motor_kv':
    case 'battery_mah':
      return trimmed(value, 1);
    case 'pinion':
    case 'spur':
    case 'cells':
      return trimmed(value, 0);
    case 'trans_ratio':
      return trimmed(value, 3);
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
 * must be positive, and `3,5` is rejected rather than guessed.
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
      return text;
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

export function parseCellsValue(cells: number): string | null {
  if (!Number.isInteger(cells) || cells < CELLS_MIN || cells > CELLS_MAX) {
    return null;
  }

  return String(cells);
}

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

/** Current cell count, or 3S for a new value. */
export function initialCells(stored: string | null | undefined): number {
  return storedCells(stored) ?? DEFAULT_CELLS;
}

export function formatCellCount(cells: number): CellsLabel {
  return formatCells(cells, DEFAULT_VOLTS_PER_CELL);
}

export function evaluateCells(
  stored: string | null | undefined,
  cells: number
): FieldEvaluation {
  const value = parseCellsValue(cells);

  if (value === null) {
    return { valid: false, changed: false, value: null };
  }

  const baseline = storedCells(stored);

  return {
    valid: true,
    changed: baseline === null || value !== String(baseline),
    value,
  };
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

  return parseFieldInput(fieldKey, String(next));
}

/* -------------------------------------------------------------------------- */
/* Pitch                                                                      */
/* -------------------------------------------------------------------------- */

export interface PitchSelection {
  option: PitchOption | typeof CUSTOM_PITCH;
  custom: string;
}

export function pitchSelection(stored: string | null | undefined): PitchSelection {
  const raw = (stored ?? '').trim();

  if (raw === '') {
    return { option: PITCH_OPTIONS[0], custom: '' };
  }

  if ((PITCH_OPTIONS as readonly string[]).includes(raw)) {
    return { option: raw as PitchOption, custom: '' };
  }

  return { option: CUSTOM_PITCH, custom: raw };
}

export function parsePitch(option: string, custom: string): string | null {
  if (option === CUSTOM_PITCH) {
    const text = custom.trim();

    return text === '' ? null : text;
  }

  return (PITCH_OPTIONS as readonly string[]).includes(option) ? option : null;
}

export function evaluatePitch(
  stored: string | null | undefined,
  option: string,
  custom: string
): FieldEvaluation {
  const value = parsePitch(option, custom);

  if (value === null) {
    return { valid: false, changed: false, value: null };
  }

  const baseline = (stored ?? '').trim() || null;

  return { valid: true, changed: value !== baseline, value };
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

/* -------------------------------------------------------------------------- */
/* Best measured speed and date                                               */
/* -------------------------------------------------------------------------- */

export interface BestSpeedEvaluation {
  valid: boolean;
  changed: boolean;
  speed: string | null;
  date: string | null;
}

/**
 * Validate the speed and date together. When the speed text has not changed,
 * the stored canonical speed is kept so editing only the date does not rewrite
 * the speed with rounded values.
 */
export function evaluateBestSpeed(
  storedSpeed: string | null | undefined,
  storedDate: string | null | undefined,
  speedInput: string,
  dateInput: string
): BestSpeedEvaluation {
  const parsedSpeed = parseFieldInput('best_speed_kmh', speedInput);
  const parsedDate = parseDateInput(dateInput);

  if (parsedSpeed === null || parsedDate === null) {
    return { valid: false, changed: false, speed: parsedSpeed, date: parsedDate };
  }

  const storedSpeedTrimmed = (storedSpeed ?? '').trim();
  const initialSpeed = initialFieldInput('best_speed_kmh', storedSpeedTrimmed);
  const baselineSpeed = parseFieldInput('best_speed_kmh', initialSpeed);
  const speedChanged =
    parsedSpeed !== (baselineSpeed ?? (storedSpeedTrimmed || null));
  const storedDateNormalised = parseDateInput(storedDate);
  const dateChanged = parsedDate !== storedDateNormalised;

  const speedValue =
    !speedChanged && storedSpeedTrimmed !== '' && baselineSpeed !== null
      ? storedSpeedTrimmed
      : parsedSpeed;

  return {
    valid: true,
    changed: speedChanged || dateChanged,
    speed: speedValue,
    date: parsedDate,
  };
}
