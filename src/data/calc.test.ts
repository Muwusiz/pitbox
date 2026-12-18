/**
 * @jest-environment node
 */
import {
  calcForCar,
  finalDriveRatio,
  rolloutMm,
  motorRpm,
  packVoltage,
  topSpeedKmh,
  topSpeedMph,
  wheelRpm,
} from './calc';

/**
 * Worked example from PLAN §3:
 *
 *   kV 2050, 6S at 3.7 V/cell, pinion 16, spur 46, transmission ratio 2.85,
 *   tire outer diameter 140 mm.
 *
 *   FDR        = 46 ÷ 16 × 2.85            = 2.875 × 2.85     = 8.19375
 *   Voltage    = 6 × 3.7                                       = 22.2 V
 *   Motor rpm  = 2050 × 22.2                                   = 45,510 rpm
 *   Wheel rpm  = 45,510 ÷ 8.19375                              = 5,554.23 rpm
 *   km/h       = 5,554.23 × π × 140 × 60 ÷ 1,000,000           = 146.57 km/h
 *   mph        = 146.57 ÷ 1.609344                             = 91.08 mph
 */
const EXAMPLE = {
  kv: 2050,
  cells: 6,
  voltsPerCell: 3.7,
  spur: 46,
  pinion: 16,
  transRatio: 2.85,
  tireOdMm: 140,
};

describe('finalDriveRatio', () => {
  it('multiplies spur over pinion by the transmission ratio', () => {
    const fdr = finalDriveRatio(46, 16, 2.85)!;

    expect(fdr).toBeCloseTo(8.19375, 6);
    expect(Number(fdr.toFixed(3))).toBe(8.194);
  });

  it('returns null for missing, zero or negative inputs', () => {
    expect(finalDriveRatio(null, 16, 2.85)).toBeNull();
    expect(finalDriveRatio(46, null, 2.85)).toBeNull();
    expect(finalDriveRatio(46, 16, null)).toBeNull();
    expect(finalDriveRatio(46, 0, 2.85)).toBeNull();
    expect(finalDriveRatio(46, 16, -2.85)).toBeNull();
    expect(finalDriveRatio(Number.NaN, 16, 2.85)).toBeNull();
  });
});

describe('packVoltage', () => {
  it('multiplies cells by volts per cell', () => {
    expect(packVoltage(6, 3.7)).toBeCloseTo(22.2, 10);
    expect(packVoltage(6, 4.2)).toBeCloseTo(25.2, 10);
    expect(packVoltage(3, 3.7)).toBeCloseTo(11.1, 10);
  });

  it('returns null for missing, zero or negative inputs', () => {
    expect(packVoltage(null, 3.7)).toBeNull();
    expect(packVoltage(6, null)).toBeNull();
    expect(packVoltage(0, 3.7)).toBeNull();
    expect(packVoltage(6, 0)).toBeNull();
    expect(packVoltage(-6, 3.7)).toBeNull();
  });
});

describe('motorRpm and wheelRpm', () => {
  it('works out the motor and wheel speeds for the example car', () => {
    const voltage = packVoltage(EXAMPLE.cells, EXAMPLE.voltsPerCell)!;
    const rpm = motorRpm(EXAMPLE.kv, voltage)!;
    const wheel = wheelRpm(rpm, finalDriveRatio(EXAMPLE.spur, EXAMPLE.pinion, EXAMPLE.transRatio))!;

    expect(rpm).toBeCloseTo(45510, 6);
    expect(wheel).toBeCloseTo(5554.23, 1);
  });

  it('returns null without a usable rpm or ratio', () => {
    expect(motorRpm(null, 22.2)).toBeNull();
    expect(motorRpm(2050, 0)).toBeNull();
    expect(wheelRpm(45510, null)).toBeNull();
    expect(wheelRpm(0, 8.19375)).toBeNull();
  });
});

describe('rolloutMm', () => {
  it('matches the worked example: π × 140 ÷ 8.19375', () => {
    expect(rolloutMm(140, 8.19375)).toBeCloseTo(53.678, 3);
  });

  it('agrees with the top speed, which is motor rpm × rollout', () => {
    const rollout = rolloutMm(
      EXAMPLE.tireOdMm,
      finalDriveRatio(EXAMPLE.spur, EXAMPLE.pinion, EXAMPLE.transRatio)
    )!;
    const rpm = EXAMPLE.kv * EXAMPLE.cells * EXAMPLE.voltsPerCell;

    expect((rpm * rollout * 60) / 1_000_000).toBeCloseTo(topSpeedKmh(EXAMPLE)!, 6);
  });

  it('returns null when an input is missing or not positive', () => {
    expect(rolloutMm(null, 8)).toBeNull();
    expect(rolloutMm(140, null)).toBeNull();
    expect(rolloutMm(0, 8)).toBeNull();
    expect(rolloutMm(140, 0)).toBeNull();
  });
});

describe('topSpeed', () => {
  it('matches the worked example in km/h and mph', () => {
    expect(topSpeedKmh(EXAMPLE)).toBeCloseTo(146.6, 1);
    expect(topSpeedMph(EXAMPLE)).toBeCloseTo(91.1, 1);
  });

  it('keeps the two units consistent', () => {
    const kmh = topSpeedKmh(EXAMPLE)!;
    const mph = topSpeedMph(EXAMPLE)!;

    expect(mph * 1.609344).toBeCloseTo(kmh, 9);
  });

  it('returns null as soon as one input is missing or zero', () => {
    expect(topSpeedKmh({ ...EXAMPLE, kv: null })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, cells: null })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, voltsPerCell: 0 })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, spur: null })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, pinion: 0 })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, transRatio: null })).toBeNull();
    expect(topSpeedKmh({ ...EXAMPLE, tireOdMm: 0 })).toBeNull();
    expect(topSpeedMph({ ...EXAMPLE, tireOdMm: null })).toBeNull();
  });
});

describe('calcForCar', () => {
  const values = {
    motor_kv: '2050',
    cells: '6',
    spur: '46',
    pinion: '16',
    trans_ratio: '2.85',
    tire_od_mm: '140',
  };

  it('reads the field keys and returns everything the car screen shows', () => {
    const calculation = calcForCar(values, 3.7);

    expect(calculation.fdr).toBeCloseTo(8.19375, 6);
    expect(calculation.voltage).toBeCloseTo(22.2, 10);
    expect(calculation.motorRpm).toBeCloseTo(45510, 6);
    expect(calculation.topSpeedKmh).toBeCloseTo(146.6, 1);
  });

  it('uses 3.75 V per cell when the car has no value of its own', () => {
    expect(calcForCar(values)).toEqual(calcForCar(values, 3.75));
    expect(calcForCar({ ...values, volts_per_cell: '50' })).toEqual(calcForCar(values, 3.75));
  });

  it('works out power to weight from the peak power, or the continuous one without a peak', () => {
    const weight = { weight_g: '4000' };

    expect(calcForCar({ ...weight, motor_peak_w: '2800', motor_cont_w: '1500' }).wattsPerKg).toBe(700);
    expect(calcForCar({ ...weight, motor_cont_w: '1500' }).wattsPerKg).toBe(375);
    expect(calcForCar({ motor_peak_w: '2800' }).wattsPerKg).toBeNull();
    expect(calcForCar(weight).wattsPerKg).toBeNull();
  });

  it("uses the car's own volts per cell", () => {
    expect(calcForCar({ ...values, volts_per_cell: '4.2' })).toEqual(calcForCar(values, 4.2));
  });

  it('returns nulls for missing or blank values', () => {
    expect(calcForCar({})).toEqual({
      fdr: null,
      rolloutMm: null,
      voltage: null,
      motorRpm: null,
      topSpeedKmh: null,
      wattsPerKg: null,
    });
    expect(calcForCar({ motor_kv: '', cells: '  ', spur: 'abc' })).toEqual({
      fdr: null,
      rolloutMm: null,
      voltage: null,
      motorRpm: null,
      topSpeedKmh: null,
      wattsPerKg: null,
    });
  });

  it('fills in each figure independently', () => {
    const calculation = calcForCar({ spur: '46', pinion: '16', trans_ratio: '2.85', cells: '6' });

    expect(calculation.fdr).toBeCloseTo(8.19375, 6);
    expect(calculation.voltage).toBeCloseTo(22.5, 10);
    expect(calculation.topSpeedKmh).toBeNull();
  });
});
