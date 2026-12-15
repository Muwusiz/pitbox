/**
 * @jest-environment node
 */
import {
  DISPLAY_UNITS,
  calculatedRows,
  carStats,
  fieldHint,
  fieldLabel,
  fieldRows,
  formatFieldValue,
  sectionHasValues,
} from './display';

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
    expect(formatFieldValue('cells', '6')).toEqual({ value: '6S', detail: '22.2 V' });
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
    expect(formatFieldValue('motor_size', '4274')).toEqual({ value: '4274' });
    expect(formatFieldValue('receiver', 'SR315')).toEqual({ value: 'SR315' });
  });

  it('shows the pitch exactly as stored', () => {
    expect(formatFieldValue('pitch', '32P')).toEqual({ value: '32P' });
    expect(formatFieldValue('pitch', 'Mod 1')).toEqual({ value: 'Mod 1' });
  });

  it('formats the best speed date in plain words', () => {
    expect(formatFieldValue('best_speed_date', '2026-05-01')).toEqual({ value: '1 May 2026' });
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

  it('shows both calculated rows when every input is filled in', () => {
    expect(calculatedRows(full)).toEqual([
      { key: 'fdr', label: 'Final drive ratio', value: '6.706' },
      { key: 'top_speed', label: 'Top speed', value: '91.4', unit: 'mph' },
    ]);
  });

  it('leaves the top speed out while an input is missing', () => {
    const keys = calculatedRows({ ...full, tire_od_mm: undefined }).map((row) => row.key);

    expect(keys).toEqual(['fdr']);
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

  it('shows the calculated top speed and the pack voltage', () => {
    expect(carStats(full)).toEqual(['91.4 mph calc', '6S · 22.2 V']);
  });

  it('shows only the pack voltage when the speed cannot be calculated', () => {
    expect(carStats({ cells: '3' })).toEqual(['3S · 11.1 V']);
  });

  it('shows nothing for an empty car', () => {
    expect(carStats({})).toEqual([]);
  });
});

describe('fieldRows', () => {
  it('keeps only filled-in fields, in registry order', () => {
    expect(
      fieldRows({ motor_kv: '2050', motor: '1515', weight_g: '2268' }, 'electronics').map(
        (row) => row.label
      )
    ).toEqual(['Motor', 'Motor kV']);
  });

  it('leaves out the ESC and servo references in M2', () => {
    expect(fieldRows({ esc_id: 'esc-1', servo_id: 'servo-1' }, 'electronics')).toEqual([]);
    expect(fieldRows({ esc_id: 'esc-1', servo_id: 'servo-1' }, 'servo')).toEqual([]);
  });

  it('returns nothing for a car with no values', () => {
    expect(fieldRows({}, 'gearing')).toEqual([]);
  });
});

describe('sectionHasValues', () => {
  it('counts hidden reference fields', () => {
    expect(sectionHasValues({ servo_id: 'servo-1' }, 'servo')).toBe(true);
    expect(sectionHasValues({ servo_id: '   ' }, 'servo')).toBe(false);
    expect(sectionHasValues({}, 'servo')).toBe(false);
  });
});
