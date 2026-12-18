/**
 * Pure calculations from PLAN §3. Every function returns null when an input is
 * missing, zero or negative, so a half-filled car simply shows nothing.
 *
 *   FDR        = (spur ÷ pinion) × transmission ratio
 *   Rollout    = π × tire OD (mm) ÷ FDR, the distance per motor turn
 *   Voltage    = cell count × the car's volts per cell
 *   Motor rpm  = kV × voltage
 *   Wheel rpm  = motor rpm ÷ FDR
 *   km/h       = wheel rpm × π × tire OD (mm) × 60 ÷ 1,000,000
 *   mph        = wheel rpm × π × tire OD (mm) × 60 ÷ 1,609,344
 *   W/kg       = peak motor power (or continuous, without a peak) ÷ weight in kg
 */
import { parseNumber } from './fields';

/** Used for a car that has no volts per cell of its own. */
export const DEFAULT_VOLTS_PER_CELL = 3.75;
export const MIN_VOLTS_PER_CELL = 1;
export const MAX_VOLTS_PER_CELL = 10;

/** A car's own volts per cell, or the default when it has none or it can't be used. */
export function carVoltsPerCell(values: Record<string, string | undefined> | null | undefined): number {
  const volts = parseNumber(values?.volts_per_cell);

  return volts !== null && volts >= MIN_VOLTS_PER_CELL && volts <= MAX_VOLTS_PER_CELL
    ? volts
    : DEFAULT_VOLTS_PER_CELL;
}

export const KM_PER_MPH = 1.609344;

/** A usable input: present, finite and strictly greater than zero. */
function positive(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }

  return value;
}

export function finalDriveRatio(
  spur: number | null | undefined,
  pinion: number | null | undefined,
  transRatio: number | null | undefined
): number | null {
  const spurTeeth = positive(spur);
  const pinionTeeth = positive(pinion);
  const ratio = positive(transRatio);

  if (spurTeeth === null || pinionTeeth === null || ratio === null) {
    return null;
  }

  return (spurTeeth / pinionTeeth) * ratio;
}

/** How far the car travels for one turn of the motor, in mm. */
export function rolloutMm(
  tireOdMm: number | null | undefined,
  fdr: number | null | undefined
): number | null {
  const tireOd = positive(tireOdMm);
  const gearRatio = positive(fdr);

  if (tireOd === null || gearRatio === null) {
    return null;
  }

  return (Math.PI * tireOd) / gearRatio;
}

export function packVoltage(
  cells: number | null | undefined,
  voltsPerCell: number | null | undefined
): number | null {
  const cellCount = positive(cells);
  const cellVolts = positive(voltsPerCell);

  if (cellCount === null || cellVolts === null) {
    return null;
  }

  return cellCount * cellVolts;
}

export interface TopSpeedInput {
  kv: number | null | undefined;
  cells: number | null | undefined;
  voltsPerCell: number | null | undefined;
  spur: number | null | undefined;
  pinion: number | null | undefined;
  transRatio: number | null | undefined;
  tireOdMm: number | null | undefined;
}

/** Motor rpm at the given voltage, or null when kV or voltage are unusable. */
export function motorRpm(
  kv: number | null | undefined,
  voltage: number | null | undefined
): number | null {
  const kvValue = positive(kv);
  const volts = positive(voltage);

  if (kvValue === null || volts === null) {
    return null;
  }

  return kvValue * volts;
}

/** Wheel rpm after gearing, or null when FDR or motor rpm are unusable. */
export function wheelRpm(
  rpm: number | null | undefined,
  fdr: number | null | undefined
): number | null {
  const motorSpeed = positive(rpm);
  const gearRatio = positive(fdr);

  if (motorSpeed === null || gearRatio === null) {
    return null;
  }

  return motorSpeed / gearRatio;
}

export function topSpeedKmh(input: TopSpeedInput): number | null {
  const fdr = finalDriveRatio(input.spur, input.pinion, input.transRatio);
  const voltage = packVoltage(input.cells, input.voltsPerCell);
  const rpm = motorRpm(input.kv, voltage);
  const wheel = wheelRpm(rpm, fdr);
  const tireOd = positive(input.tireOdMm);

  if (wheel === null || tireOd === null) {
    return null;
  }

  return (wheel * Math.PI * tireOd * 60) / 1_000_000;
}

export function topSpeedMph(input: TopSpeedInput): number | null {
  const kmh = topSpeedKmh(input);

  return kmh === null ? null : kmh / KM_PER_MPH;
}

export interface CarCalculation {
  fdr: number | null;
  rolloutMm: number | null;
  voltage: number | null;
  motorRpm: number | null;
  topSpeedKmh: number | null;
  /** Watts for each kilogram the car weighs. */
  wattsPerKg: number | null;
}

/** Motor power for each kilogram: the peak power, or the continuous one when there's no peak. */
export function wattsPerKg(
  peakW: number | null | undefined,
  continuousW: number | null | undefined,
  weightG: number | null | undefined
): number | null {
  const power = positive(peakW) ?? positive(continuousW);
  const grams = positive(weightG);

  if (power === null || grams === null) {
    return null;
  }

  return power / (grams / 1000);
}

/**
 * Work out everything the car screen shows from stored field values, with the
 * car's own volts per cell.
 */
export function calcForCar(
  values: Record<string, string | undefined> | null | undefined,
  voltsPerCell: number = carVoltsPerCell(values)
): CarCalculation {
  const fields = values ?? {};

  const kv = parseNumber(fields.motor_kv);
  const cells = parseNumber(fields.cells);
  const spur = parseNumber(fields.spur);
  const pinion = parseNumber(fields.pinion);
  const transRatio = parseNumber(fields.trans_ratio);
  const tireOdMm = parseNumber(fields.tire_od_mm);
  const fdr = finalDriveRatio(spur, pinion, transRatio);
  const voltage = packVoltage(cells, voltsPerCell);

  return {
    fdr,
    rolloutMm: rolloutMm(tireOdMm, fdr),
    voltage,
    motorRpm: motorRpm(kv, voltage),
    topSpeedKmh: topSpeedKmh({
      kv,
      cells,
      voltsPerCell,
      spur,
      pinion,
      transRatio,
      tireOdMm,
    }),
    wattsPerKg: wattsPerKg(
      parseNumber(fields.motor_peak_w),
      parseNumber(fields.motor_cont_w),
      parseNumber(fields.weight_g)
    ),
  };
}
