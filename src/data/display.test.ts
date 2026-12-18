/**
 * @jest-environment node
 */
import {
  DISPLAY_UNITS,
  calculatedRows,
  carStats,
  fieldHint,
  fieldLabel,
  formatFieldValue,
  servoSpecs,
  topSpeedStat,
} from './display';
import { DEFAULT_SETTINGS, GARAGE_STATS, applySettings } from './settings';

describe('DISPLAY_UNITS', () => {
  it('uses the pre-Settings defaults', () => {
    expect(DISPLAY_UNITS).toEqual({
      speed: 'mph',
      weight: 'lb',
      torque: 'oz-in',
      length: 'mm',
    });
  });
});

describe('formatFieldValue', () => {
  it('shows kV with its unit', () => {
    expect(formatFieldValue('motor_kv', '2050')).toEqual({ value: '2050', unit: 'kV' });
  });

  it('shows the cell count with the pack voltage underneath', () => {
    expect(formatFieldValue('cells', '6')).toEqual({ value: '6S', detail: '22.5 V' });
  });

  it('converts grams to pounds with one decimal', () => {
    expect(formatFieldValue('weight_g', '2268')).toEqual({ value: '5.0', unit: 'lb' });
  });

  it('shows teeth with a T', () => {
    expect(formatFieldValue('pinion', '17')).toEqual({ value: '17', unit: 'T' });
    expect(formatFieldValue('spur', '40')).toEqual({ value: '40', unit: 'T' });
  });

  it('shows the transmission ratio as a plain number', () => {
    expect(formatFieldValue('trans_ratio', '2.85')).toEqual({ value: '2.85' });
  });

  it('keeps at most three decimals on ratios and drops trailing zeros', () => {
    expect(formatFieldValue('trans_ratio', '2.1234')).toEqual({ value: '2.123' });
    expect(formatFieldValue('trans_ratio', '3.000')).toEqual({ value: '3' });
  });

  it('shows tire diameter in millimetres', () => {
    expect(formatFieldValue('tire_od_mm', '115')).toEqual({ value: '115', unit: 'mm' });
    expect(formatFieldValue('tire_od_mm', '57.50')).toEqual({ value: '57.5', unit: 'mm' });
  });

  it('converts the best measured speed to mph with one decimal', () => {
    expect(formatFieldValue('best_speed_kmh', '87.2')).toEqual({ value: '54.2', unit: 'mph' });
  });

  it('shows the battery capacity with mAh', () => {
    expect(formatFieldValue('battery_mah', '6500')).toEqual({ value: '6500', unit: 'mAh' });
  });

  it('shows text fields exactly as stored', () => {
    expect(formatFieldValue('motor', '1515 Sensored')).toEqual({ value: '1515 Sensored' });
    expect(formatFieldValue('receiver', 'SR315')).toEqual({ value: 'SR315' });
  });

  it('shows the pitch exactly as stored', () => {
    expect(formatFieldValue('pitch', '32P')).toEqual({ value: '32P' });
    expect(formatFieldValue('pitch', 'Mod 1')).toEqual({ value: 'Mod 1' });
  });

  it('formats the best speed date in plain words', () => {
    expect(formatFieldValue('best_speed_date', '2026-05-01')).toEqual({
      value: expect.stringMatching(/^(1 May|May 1,) 2026$/),
    });
  });

  it('returns nothing for a missing or blank value', () => {
    expect(formatFieldValue('motor_kv', '')).toEqual({ value: '' });
    expect(formatFieldValue('motor_kv', '   ')).toEqual({ value: '' });
    expect(formatFieldValue('motor_kv', null)).toEqual({ value: '' });
    expect(formatFieldValue('motor_kv', undefined)).toEqual({ value: '' });
  });

  it('falls back to the stored text when a number cannot be parsed', () => {
    expect(formatFieldValue('motor_kv', 'about 2000')).toEqual({ value: 'about 2000' });
    expect(formatFieldValue('cells', '6S')).toEqual({ value: '6S' });
  });

  it('leaves an unknown field key alone', () => {
    expect(formatFieldValue('not_a_field', 'x')).toEqual({ value: 'x' });
  });
});

describe('labels and hints', () => {
  it('uses sentence case labels', () => {
    expect(fieldLabel('motor_kv')).toBe('Motor kV');
    expect(fieldLabel('cells')).toBe('Cell count');
    expect(fieldLabel('trans_ratio')).toBe('Transmission ratio');
    expect(fieldLabel('tire_od_mm')).toBe('Tire diameter');
    expect(fieldLabel('best_speed_kmh')).toBe('Best measured speed');
  });

  it('explains the transmission ratio', () => {
    expect(fieldHint('trans_ratio')).toBe(
      "Internal gear ratio of the transmission, listed in the car's manual."
    );
  });

  it('has no hint for obvious fields', () => {
    expect(fieldHint('pinion')).toBeUndefined();
  });
});

describe('calculatedRows', () => {
  const full = {
    motor_kv: '2050',
    cells: '6',
    spur: '40',
    pinion: '17',
    trans_ratio: '2.85',
    tire_od_mm: '115',
  };

  it('shows nothing for an empty car', () => {
    expect(calculatedRows({})).toEqual([]);
    expect(calculatedRows(null)).toEqual([]);
  });

  it('shows the final drive ratio once the gearing is known', () => {
    expect(calculatedRows({ spur: '40', pinion: '17', trans_ratio: '2.85' })).toEqual([
      { key: 'fdr', label: 'Final drive ratio', value: '6.706' },
    ]);
  });

  it('shows every calculated row when every input is filled in', () => {
    expect(calculatedRows(full)).toEqual([
      { key: 'fdr', label: 'Final drive ratio', value: '6.706' },
      { key: 'rollout', label: 'Rollout', value: '53.9', unit: 'mm' },
      { key: 'motor_rpm', label: 'Motor RPM', value: '46,125' },
      { key: 'top_speed', label: 'Calc. top speed', value: '92.6', unit: 'mph' },
    ]);
  });

  it('converts rollout and top speed to the units chosen in Settings', () => {
    applySettings({
      ...DEFAULT_SETTINGS,
      units: { ...DEFAULT_SETTINGS.units, length: 'in', speed: 'km/h' },
    });

    try {
      expect(calculatedRows(full).slice(1)).toEqual([
        { key: 'rollout', label: 'Rollout', value: '2.12', unit: 'in' },
        { key: 'motor_rpm', label: 'Motor RPM', value: '46,125' },
        { key: 'top_speed', label: 'Calc. top speed', value: '149.1', unit: 'km/h' },
      ]);
    } finally {
      applySettings(DEFAULT_SETTINGS);
    }
  });

  it('shows rollout without a motor or battery', () => {
    const keys = calculatedRows({ ...full, motor_kv: undefined, cells: undefined }).map(
      (row) => row.key
    );

    expect(keys).toEqual(['fdr', 'rollout']);
  });

  it('leaves the top speed out while an input is missing', () => {
    const keys = calculatedRows({ ...full, tire_od_mm: undefined }).map((row) => row.key);

    expect(keys).toEqual(['fdr', 'motor_rpm']);
  });

  it("shows motor RPM from kV and cells alone, at the car's volts per cell", () => {
    applySettings({ ...DEFAULT_SETTINGS, garageStats: ['motor_rpm'] });

    try {
      const values = { motor_kv: '2050', cells: '6', volts_per_cell: '4.2' };

      expect(calculatedRows(values)).toEqual([
        { key: 'motor_rpm', label: 'Motor RPM', value: '51,660' },
      ]);
      expect(carStats(values)).toEqual([{ key: 'motor_rpm', label: 'Motor RPM', value: '51,660' }]);
    } finally {
      applySettings(DEFAULT_SETTINGS);
    }
  });
});

describe('power to weight', () => {
  const values = { weight_g: '4000', motor_peak_w: '2800' };

  it('shows watts per pound or per kilogram, by the weight unit', () => {
    expect(calculatedRows(values)).toEqual([
      { key: 'power_to_weight', label: 'Power to weight', value: '318', unit: 'W/lb' },
    ]);

    applySettings({ ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units, weight: 'kg' } });

    try {
      expect(calculatedRows(values)).toEqual([
        { key: 'power_to_weight', label: 'Power to weight', value: '700', unit: 'W/kg' },
      ]);
    } finally {
      applySettings(DEFAULT_SETTINGS);
    }
  });

  it('shows motor power in watts', () => {
    expect(formatFieldValue('motor_peak_w', '2800')).toEqual({ value: '2,800', unit: 'W' });
  });
});

describe('carStats', () => {
  const full = {
    motor_kv: '2050',
    cells: '6',
    spur: '40',
    pinion: '17',
    trans_ratio: '2.85',
    tire_od_mm: '115',
  };

  afterEach(() => applySettings(DEFAULT_SETTINGS));

  it('shows the four default stats', () => {
    expect(carStats(full)).toEqual([
      { key: 'top_speed', label: 'Calc. speed', value: '92.6', unit: 'mph' },
      { key: 'voltage', label: '22.5 V', value: '6S' },
      { key: 'motor_kv', label: 'Motor', value: '2050', unit: 'kV' },
      { key: 'fdr', label: 'Final drive', value: '6.71' },
    ]);
  });

  it('shows nothing for an empty car', () => {
    expect(carStats({})).toEqual([]);
    expect(carStats(null)).toEqual([]);
  });

  it('follows the chosen stats and their order', () => {
    applySettings({ ...DEFAULT_SETTINGS, garageStats: ['weight', 'rollout', 'best_speed'] });

    expect(carStats({ ...full, best_speed_kmh: '87.2', weight_g: '2268' })).toEqual([
      { key: 'weight', label: 'Weight', value: '5.0', unit: 'lb' },
      { key: 'rollout', label: 'Rollout', value: '53.9', unit: 'mm' },
      { key: 'best_speed', label: 'Best speed', value: '54.2', unit: 'mph' },
    ]);
  });

  it('skips stats a car has no value for', () => {
    applySettings({ ...DEFAULT_SETTINGS, garageStats: [...GARAGE_STATS] });

    expect(carStats({ motor_kv: '2050' }).map((stat) => stat.key)).toEqual(['motor_kv']);
  });

  it("uses the chosen units and the car's volts per cell", () => {
    applySettings({
      ...DEFAULT_SETTINGS,
      units: { ...DEFAULT_SETTINGS.units, speed: 'km/h', length: 'in' },
      garageStats: ['top_speed', 'voltage', 'rollout'],
    });

    expect(carStats({ ...full, volts_per_cell: '4.2' })).toEqual([
      { key: 'top_speed', label: 'Calc. speed', value: '167.0', unit: 'km/h' },
      { key: 'voltage', label: '25.2 V', value: '6S' },
      { key: 'rollout', label: 'Rollout', value: '2.12', unit: 'in' },
    ]);
  });
});

describe('servoSpecs', () => {
  it('shows the highest voltage without naming it', () => {
    expect(
      servoSpecs([
        { voltage: 7.4, speed_s60: 0.08, torque_kgcm: 35 },
        { voltage: 6, speed_s60: 0.1, torque_kgcm: 20 },
      ])
    ).toEqual({ label: 'Speed and torque', value: '0.08 s · 486 oz-in' });
  });

  it('leaves out missing speed or torque values', () => {
    expect(servoSpecs([{ voltage: 6, speed_s60: null, torque_kgcm: 20 }])).toEqual({
      label: 'Torque',
      value: '278 oz-in',
    });
    expect(servoSpecs([{ voltage: 6, speed_s60: 0.1, torque_kgcm: null }])).toEqual({
      label: 'Speed',
      value: '0.10 s',
    });
    expect(servoSpecs([{ voltage: 6, speed_s60: null, torque_kgcm: null }])).toBeNull();
    expect(servoSpecs([])).toBeNull();
  });
});

describe('topSpeedStat', () => {
  const values = {
    motor_kv: '2050',
    cells: '6',
    pinion: '16',
    spur: '46',
    trans_ratio: '2.85',
    tire_od_mm: '140',
  };

  it('needs every value the calculation uses', () => {
    expect(topSpeedStat(values)).toMatchObject({ label: 'Calc. speed', unit: 'mph' });
    expect(topSpeedStat({ ...values, pinion: undefined })).toBeNull();
    expect(topSpeedStat({})).toBeNull();
  });
});
