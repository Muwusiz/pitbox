/**
 * Unit conversions for the Settings choices. The database always stores the
 * canonical unit (weight in g, length in mm, speed in km/h, torque in kg-cm);
 * these helpers convert at the edge, where the user picks a unit.
 *
 * Known values used by the tests:
 *   1 lb      = 453.59237 g
 *   1 oz      = 28.349523125 g
 *   1 mph     = 1.609344 km/h
 *   1 kg-cm   = 13.8874 oz-in (the conventional 4-decimal rounding)
 *   1 in      = 25.4 mm
 */
export type WeightUnit = 'g' | 'oz' | 'lb' | 'kg';
export type SpeedUnit = 'km/h' | 'mph';
export type TorqueUnit = 'kg-cm' | 'oz-in';
export type LengthUnit = 'mm' | 'in';

export const GRAMS_PER_UNIT: Record<WeightUnit, number> = {
  g: 1,
  oz: 28.349523125,
  lb: 453.59237,
  kg: 1000,
};

export const KMH_PER_UNIT: Record<SpeedUnit, number> = {
  'km/h': 1,
  mph: 1.609344,
};

export const KGCM_PER_UNIT: Record<TorqueUnit, number> = {
  'kg-cm': 1,
  'oz-in': 1 / 13.8874,
};

export const MM_PER_UNIT: Record<LengthUnit, number> = {
  mm: 1,
  in: 25.4,
};

export const WEIGHT_UNITS: readonly WeightUnit[] = ['g', 'oz', 'lb', 'kg'];
export const SPEED_UNITS: readonly SpeedUnit[] = ['km/h', 'mph'];
export const TORQUE_UNITS: readonly TorqueUnit[] = ['kg-cm', 'oz-in'];
export const LENGTH_UNITS: readonly LengthUnit[] = ['mm', 'in'];

/** Returns null for missing or non-finite input. */
function finite(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  return value;
}

export function weightToGrams(value: number | null | undefined, unit: WeightUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount * GRAMS_PER_UNIT[unit];
}

export function weightFromGrams(
  grams: number | null | undefined,
  unit: WeightUnit
): number | null {
  const amount = finite(grams);

  return amount === null ? null : amount / GRAMS_PER_UNIT[unit];
}

export function speedToKmh(value: number | null | undefined, unit: SpeedUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount * KMH_PER_UNIT[unit];
}

export function speedFromKmh(value: number | null | undefined, unit: SpeedUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount / KMH_PER_UNIT[unit];
}

export function torqueToKgCm(value: number | null | undefined, unit: TorqueUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount * KGCM_PER_UNIT[unit];
}

export function torqueFromKgCm(
  value: number | null | undefined,
  unit: TorqueUnit
): number | null {
  const amount = finite(value);

  return amount === null ? null : amount / KGCM_PER_UNIT[unit];
}

export function lengthToMm(value: number | null | undefined, unit: LengthUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount * MM_PER_UNIT[unit];
}

export function lengthFromMm(value: number | null | undefined, unit: LengthUnit): number | null {
  const amount = finite(value);

  return amount === null ? null : amount / MM_PER_UNIT[unit];
}

/** Decimals a length is shown with, at most. */
export const LENGTH_PLACES = 2;

/** A weight to two decimals in pounds and kilograms ("0.45", "5.0"), and in whole grams. */
export function formatWeight(value: number, unit: WeightUnit): string {
  switch (unit) {
    case 'g':
      return value.toFixed(0);
    case 'oz':
      return value.toFixed(1);
    default:
      return value.toFixed(2).replace(/0$/, '');
  }
}

export interface CellsLabel {
  /** e.g. "6S" */
  label: string;
  /** e.g. "22.2 V" */
  voltage: string;
}

/**
 * The cell count shown as "6S" with its pack voltage underneath. Returns empty
 * strings when there is no usable cell count, so screens can skip the row.
 */
export function formatCells(
  cells: number | null | undefined,
  voltsPerCell: number | null | undefined
): CellsLabel {
  const cellCount = finite(cells);
  const cellVolts = finite(voltsPerCell);

  if (cellCount === null || cellCount <= 0) {
    return { label: '', voltage: '' };
  }

  if (cellVolts === null || cellVolts <= 0) {
    return { label: `${cellCount}S`, voltage: '' };
  }

  return {
    label: `${cellCount}S`,
    voltage: `${(cellCount * cellVolts).toFixed(1)} V`,
  };
}
