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
  | 'date-number';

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
  | 'date';

export interface FieldDef {
  key: string;
  section: FieldSection;
  kind: FieldKind;
  unit?: FieldUnit;
}

export const FIELDS = [
  { key: 'weight_g', section: 'car', kind: 'number', unit: 'g' },
  { key: 'motor', section: 'electronics', kind: 'text' },
  { key: 'motor_size', section: 'electronics', kind: 'text' },
  { key: 'motor_kv', section: 'electronics', kind: 'number', unit: 'kV' },
  { key: 'esc_id', section: 'electronics', kind: 'ref' },
  { key: 'battery_mah', section: 'electronics', kind: 'number', unit: 'mAh' },
  { key: 'cells', section: 'electronics', kind: 'cells', unit: 'S' },
  { key: 'receiver', section: 'electronics', kind: 'text' },
  { key: 'servo_id', section: 'servo', kind: 'ref' },
  { key: 'pinion', section: 'gearing', kind: 'integer', unit: 'teeth' },
  { key: 'spur', section: 'gearing', kind: 'integer', unit: 'teeth' },
  { key: 'trans_ratio', section: 'gearing', kind: 'number', unit: 'ratio' },
  { key: 'pitch', section: 'gearing', kind: 'pitch' },
  { key: 'tire_od_mm', section: 'gearing', kind: 'number', unit: 'mm' },
  { key: 'best_speed_kmh', section: 'performance', kind: 'number', unit: 'km/h' },
  { key: 'best_speed_date', section: 'performance', kind: 'date-number', unit: 'date' },
] as const satisfies readonly FieldDef[];

export type FieldKey = (typeof FIELDS)[number]['key'];

export const FIELD_KEYS: readonly FieldKey[] = FIELDS.map((field) => field.key);

const fieldsByKey = new Map<string, FieldDef>(FIELDS.map((field) => [field.key, field]));

export function isFieldKey(key: string): key is FieldKey {
  return fieldsByKey.has(key);
}

export function getField(key: string): FieldDef | undefined {
  return fieldsByKey.get(key);
}

export function fieldsInSection(section: FieldSection): FieldDef[] {
  return FIELDS.filter((field) => field.section === section);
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
