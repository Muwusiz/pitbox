/**
 * The car field registry: every field on a car except Name, Photos, the to-do
 * list and the calculated values (FDR, calculated top speed), which are handled
 * separately.
 *
 * Values are stored as text in `car_values.value`. Numbers use the canonical
 * unit named here: weight in grams, tire outer diameter in millimetres, speeds
 * in km/h, torque in kg-cm. Unit conversion lives in `units.ts`; screens show
 * whatever unit the Settings choose and store the canonical one.
 */
export type FieldSection = 'car' | 'electronics' | 'servo' | 'gearing' | 'performance';

export type FieldKind =
  | 'text'
  | 'number'
  | 'integer'
  | 'cells'
  | 'pitch'
  | 'ref'
  | 'date-number'
  /** One people added: text, shown with its unit. */
  | 'custom';

/** Canonical storage unit for the numeric field kinds. */
export type FieldUnit =
  | 'g'
  | 'mm'
  | 'km/h'
  | 'kg-cm'
  | 'kV'
  | 'mAh'
  | 'ratio'
  | 'teeth'
  | 'S'
  | 'V'
  | 'W'
  | 'date';

export interface FieldDef {
  key: string;
  /** Custom values don't have one, because each phone's layout places them, and notes have their own sheet. */
  section?: FieldSection;
  kind: FieldKind;
  unit?: FieldUnit;
}

export const FIELDS = [
  { key: 'weight_g', section: 'car', kind: 'number', unit: 'g' },
  { key: 'motor', section: 'electronics', kind: 'text' },
  { key: 'motor_kv', section: 'electronics', kind: 'number', unit: 'kV' },
  { key: 'motor_peak_w', section: 'electronics', kind: 'number', unit: 'W' },
  { key: 'motor_cont_w', section: 'electronics', kind: 'number', unit: 'W' },
  { key: 'esc_id', section: 'electronics', kind: 'ref' },
  { key: 'battery_mah', section: 'electronics', kind: 'number', unit: 'mAh' },
  { key: 'cells', section: 'electronics', kind: 'cells', unit: 'S' },
  { key: 'volts_per_cell', section: 'electronics', kind: 'number', unit: 'V' },
  { key: 'receiver', section: 'electronics', kind: 'text' },
  { key: 'servo_id', section: 'servo', kind: 'ref' },
  { key: 'pinion', section: 'gearing', kind: 'integer', unit: 'teeth' },
  { key: 'spur', section: 'gearing', kind: 'integer', unit: 'teeth' },
  { key: 'trans_ratio', section: 'gearing', kind: 'number', unit: 'ratio' },
  { key: 'pitch', section: 'gearing', kind: 'pitch' },
  { key: 'tire_od_mm', section: 'gearing', kind: 'number', unit: 'mm' },
  { key: 'best_speed_kmh', section: 'performance', kind: 'number', unit: 'km/h' },
  { key: 'best_speed_date', section: 'performance', kind: 'date-number', unit: 'date' },
  { key: 'notes', kind: 'text' },
] as const satisfies readonly FieldDef[];

/** A value people added, by the id of its row in `custom_fields`. */
export type CustomKey = `field-${string}`;

export type BuiltInFieldKey = (typeof FIELDS)[number]['key'];

export type FieldKey = BuiltInFieldKey | CustomKey;

/** A change holds the old and the new text, and the server refuses very large ones. */
export const MAX_NOTES_LENGTH = 20_000;

export const FIELD_KEYS: readonly BuiltInFieldKey[] = FIELDS.map((field) => field.key);

const fieldsByKey = new Map<string, FieldDef>(FIELDS.map((field) => [field.key, field]));

const CUSTOM_PREFIX = 'field-';

interface CustomInfo {
  id: string;
  name: string;
  unit: string | null;
}

let customByKey = new Map<string, CustomInfo>();

export function customKey(id: string): CustomKey {
  return `${CUSTOM_PREFIX}${id}`;
}

export function isCustomKey(key: string): key is CustomKey {
  return key.startsWith(CUSTOM_PREFIX);
}

export function customId(key: CustomKey): string {
  return key.slice(CUSTOM_PREFIX.length);
}

/** The garage's custom values, kept current by `applySettings` for display code. */
export function setCustomFields(fields: readonly CustomInfo[]): void {
  customByKey = new Map(fields.map((field) => [customKey(field.id), field]));
}

export function customInfo(key: string): CustomInfo | undefined {
  return customByKey.get(key);
}

export function isFieldKey(key: string): key is FieldKey {
  return fieldsByKey.has(key) || isCustomKey(key);
}

export function getField(key: string): FieldDef | undefined {
  return fieldsByKey.get(key) ?? (customByKey.has(key) ? { key, kind: 'custom' } : undefined);
}

export function fieldsInSection(section: FieldSection): FieldDef[] {
  return FIELDS.filter((field) => 'section' in field && field.section === section);
}

/**
 * Parse a stored numeric value. Returns null for missing, blank or unparseable
 * text so calculations can treat every bad input the same way.
 */
export function parseNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed === '') {
    return null;
  }

  const parsed = Number(trimmed);

  return Number.isFinite(parsed) ? parsed : null;
}
