/** Trying other gearing on a car without changing the car. */
import { DEFAULT_VOLTS_PER_CELL } from './calc';
import { topSpeedStat } from './display';
import { DEFAULT_CELLS, TEETH_MIN, parseFieldInput, stepFieldInfo, stepFieldValue } from './edit';
import { parseNumber } from './fields';

/** Everything the calculated speed needs, gears first. */
export const GEARING_FIELDS = [
  'pinion',
  'spur',
  'trans_ratio',
  'tire_od_mm',
  'motor_kv',
  'cells',
  'volts_per_cell',
] as const;

export type GearingField = (typeof GEARING_FIELDS)[number];
export type GearingValues = Record<GearingField, string>;

/** What the car has now, to start from. */
export function gearingValues(values: Record<string, string | undefined>): GearingValues {
  return Object.fromEntries(
    GEARING_FIELDS.map((key) => [
      key,
      values[key] ?? (key === 'volts_per_cell' ? String(DEFAULT_VOLTS_PER_CELL) : ''),
    ])
  ) as GearingValues;
}

/** With what was typed in one field. Text that isn't a usable number leaves it empty. */
export function tryTyped(values: GearingValues, key: GearingField, input: string): GearingValues {
  return { ...values, [key]: parseFieldInput(key, input) ?? '' };
}

/** One step on a field's stepper. An empty cell count starts at the usual one. */
export function tryStep(values: GearingValues, key: GearingField, delta: number): GearingValues {
  const next =
    key === 'cells' && stepFieldInfo(key, values[key]) === null
      ? String(DEFAULT_CELLS)
      : stepFieldValue(key, values[key], delta);

  return next === null ? values : { ...values, [key]: next };
}

/** The fields still needed for a speed. */
export function missingForSpeed(values: GearingValues): GearingField[] {
  return GEARING_FIELDS.filter((key) => !((parseNumber(values[key]) ?? 0) > 0));
}

/** The gears that get a list of speeds. */
export type Gear = 'pinion' | 'spur';

export interface GearSpeed {
  teeth: number;
  speed: string;
  /** Whether it's the one being tried. */
  tried: boolean;
  /** Whether it's the one on the car. */
  onCar: boolean;
}

const EACH_SIDE = 5;

/**
 * The speed with each pinion or spur near the car's own, or near the one being
 * tried when that's further away. Empty while something else is missing.
 */
export function gearSpeeds(
  values: GearingValues,
  gear: Gear,
  carTeeth: string | undefined
): GearSpeed[] {
  const tried = parseNumber(values[gear]);
  const own = parseNumber(carTeeth);
  const middle =
    own !== null && (tried === null || Math.abs(tried - own) <= EACH_SIDE) ? own : tried;

  if (middle === null) {
    return [];
  }

  const rows: GearSpeed[] = [];

  for (let teeth = Math.max(TEETH_MIN, middle - EACH_SIDE); teeth <= middle + EACH_SIDE; teeth++) {
    const speed = topSpeedStat({ ...values, [gear]: String(teeth) });

    if (speed) {
      rows.push({
        teeth,
        speed: `${speed.value} ${speed.unit ?? ''}`.trim(),
        tried: teeth === tried,
        onCar: teeth === own,
      });
    }
  }

  return rows;
}

/** Whether anything differs from what the car has. */
export function isChanged(
  values: GearingValues,
  carValues: Record<string, string | undefined>
): boolean {
  const own = gearingValues(carValues);

  // As numbers, so typing 3.75 over 3.750 isn't a change.
  return GEARING_FIELDS.some((key) => parseNumber(values[key]) !== parseNumber(own[key]));
}
