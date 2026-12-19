/**
 * @jest-environment node
 */
import { gearSpeeds, gearingValues, isChanged, missingForSpeed, tryStep, tryTyped } from './gearing';

const car = {
  motor_kv: '2400',
  cells: '3',
  pinion: '13',
  spur: '54',
  trans_ratio: '2.85',
  tire_od_mm: '110',
};

it('lists the speed for the pinions around the car\'s own', () => {
  const rows = gearSpeeds(gearingValues(car), 'pinion', car.pinion);

  expect(rows.map((row) => row.teeth)).toEqual([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  expect(rows.find((row) => row.onCar)).toEqual({
    teeth: 13,
    speed: '29.4 mph',
    tried: true,
    onCar: true,
  });
});

it('follows a pinion far from the car\'s, and stays put for a near one', () => {
  const values = gearingValues(car);

  expect(gearSpeeds(tryTyped(values, 'pinion', '16'), 'pinion', '13')[0].teeth).toBe(8);
  expect(gearSpeeds(tryTyped(values, 'pinion', '30'), 'pinion', '13')[0].teeth).toBe(25);
  expect(gearSpeeds(tryTyped(values, 'pinion', '2'), 'pinion', undefined)[0].teeth).toBe(1);
});

it('works with steps, typed values and what is missing', () => {
  let values = gearingValues({});

  expect(missingForSpeed(values)).not.toContain('volts_per_cell');
  expect(gearSpeeds(values, 'pinion', undefined)).toEqual([]);

  values = tryStep(values, 'cells', 1);
  expect(values.cells).toBe('3');
  expect(tryStep(values, 'cells', 1).cells).toBe('4');
  expect(tryStep(values, 'volts_per_cell', 1).volts_per_cell).toBe('3.8');
  expect(tryTyped(values, 'trans_ratio', '2,85').trans_ratio).toBe('2.85');
  expect(tryTyped(values, 'trans_ratio', 'x').trans_ratio).toBe('');
});

it('can be reset after any change, with or without a speed', () => {
  const values = gearingValues({ pinion: '13' });

  expect(isChanged(values, { pinion: '13' })).toBe(false);
  expect(isChanged(tryStep(values, 'pinion', 1), { pinion: '13' })).toBe(true);
  expect(isChanged(tryTyped(values, 'pinion', ''), { pinion: '13' })).toBe(true);
});

it('lists the speed for the spurs around the car\'s own, slower with more teeth', () => {
  const values = tryStep(gearingValues(car), 'spur', 1);
  const rows = gearSpeeds(values, 'spur', car.spur);

  expect(rows.map((row) => row.teeth)).toEqual([49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59]);
  expect(rows.find((row) => row.onCar)).toMatchObject({ teeth: 54, speed: '29.4 mph' });
  expect(rows.find((row) => row.tried)?.teeth).toBe(55);
  expect(parseFloat(rows[0].speed)).toBeGreaterThan(parseFloat(rows[10].speed));
});
