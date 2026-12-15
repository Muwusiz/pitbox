/**
 * @jest-environment node
 */
import {
  CUSTOM_PITCH,
  PITCH_OPTIONS,
  editKindForField,
  editableFieldsInSection,
  editorFieldKey,
  emptyEditableFields,
  evaluateBestSpeed,
  evaluateCells,
  evaluateFieldInput,
  evaluatePitch,
  evaluateRename,
  formatCellCount,
  formatDateValue,
  initialCells,
  initialDateObject,
  initialDateString,
  initialFieldInput,
  parseCellsValue,
  parseDateInput,
  parseFieldInput,
  parsePitch,
  pitchSelection,
  stepFieldInfo,
  stepFieldValue,
  storedCells,
  todayDateString,
  unitForField,
} from './edit';

describe('editable field list', () => {
  it('leaves out ESC, servo and the separate date row', () => {
    expect(editKindForField('esc_id')).toBeNull();
    expect(editKindForField('servo_id')).toBeNull();
    expect(editKindForField('best_speed_date')).toBeNull();
    expect(editKindForField('motor')).toBe('text');
    expect(editKindForField('weight_g')).toBe('number');
    expect(editKindForField('pinion')).toBe('integer');
    expect(editKindForField('cells')).toBe('cells');
    expect(editKindForField('pitch')).toBe('pitch');
    expect(editKindForField('best_speed_kmh')).toBe('best_speed');
  });

  it('lists the editable fields of a section in registry order', () => {
    expect(editableFieldsInSection('car').map((field) => field.key)).toEqual(['weight_g']);
    expect(editableFieldsInSection('servo')).toEqual([]);
    expect(editableFieldsInSection('performance').map((field) => field.key)).toEqual([
      'best_speed_kmh',
    ]);
  });

  it('lists only the empty fields of a section for Add details', () => {
    expect(
      emptyEditableFields({ motor: '1515', cells: '   ' }, 'electronics').map(
        (field) => field.key
      )
    ).toEqual([
      'motor_size',
      'motor_kv',
      'esc_id',
      'battery_mah',
      'cells',
      'receiver',
      'servo_id',
    ]);
    expect(emptyEditableFields({ weight_g: '2268' }, 'car')).toEqual([]);
    expect(emptyEditableFields({ esc_id: 'esc-1' }, 'electronics')).toHaveLength(7);
    expect(emptyEditableFields({}, 'servo').map((field) => field.key)).toEqual(['servo_id']);
    expect(emptyEditableFields({ servo_id: 'servo-1' }, 'servo')).toEqual([]);
  });

  it('maps the date row to the best speed editor', () => {
    expect(editorFieldKey('best_speed_date')).toBe('best_speed_kmh');
    expect(editorFieldKey('best_speed_kmh')).toBe('best_speed_kmh');
    expect(editorFieldKey('pinion')).toBe('pinion');
    expect(unitForField('weight_g')).toBe('lb');
    expect(unitForField('best_speed_kmh')).toBe('mph');
    expect(unitForField('pinion')).toBe('T');
    expect(unitForField('trans_ratio')).toBeUndefined();
  });
});

describe('initial values and round trips', () => {
  const stored: Record<string, string> = {
    weight_g: '2268',
    motor: '1515 Sensored',
    motor_size: '4274',
    motor_kv: '2050',
    battery_mah: '6500',
    cells: '6',
    receiver: 'SR315',
    pinion: '17',
    spur: '40',
    trans_ratio: '2.85',
    pitch: 'Mod 1',
    tire_od_mm: '57.5',
    best_speed_kmh: '87.23',
  };

  it('round trips every editable field kind', () => {
    for (const [key, value] of Object.entries(stored)) {
      const display = initialFieldInput(key, value);
      expect(parseFieldInput(key, display)).toBe(value);
    }
  });

  it('prefills numbers in their display units', () => {
    expect(initialFieldInput('weight_g', '2268')).toBe('5.0');
    expect(initialFieldInput('best_speed_kmh', '87.2')).toBe('54.2');
    expect(initialFieldInput('tire_od_mm', '57.50')).toBe('57.5');
    expect(initialFieldInput('trans_ratio', '3.000')).toBe('3');
    expect(initialFieldInput('pinion', '17')).toBe('17');
    expect(initialFieldInput('motor', '  1515  ')).toBe('1515');
  });

  it('blanks an empty or missing value', () => {
    expect(initialFieldInput('motor_kv', null)).toBe('');
    expect(initialFieldInput('motor_kv', '   ')).toBe('');
    expect(initialFieldInput('weight_g', undefined)).toBe('');
  });

  it('prefills a custom pitch and picks a known pitch', () => {
    expect(initialFieldInput('pitch', '32P')).toBe('32P');
    expect(pitchSelection('32P')).toEqual({ option: '32P', custom: '' });
    expect(pitchSelection('Mod 1.25')).toEqual({ option: CUSTOM_PITCH, custom: 'Mod 1.25' });
    expect(pitchSelection(null)).toEqual({ option: PITCH_OPTIONS[0], custom: '' });
    expect(initialFieldInput('pitch', 'Mod 1.25')).toBe('Mod 1.25');
  });

  it('converts pounds to grams on save', () => {
    expect(parseFieldInput('weight_g', '5.0')).toBe('2268');
    expect(parseFieldInput('weight_g', ' 5 ')).toBe('2268');
  });

  it('converts miles per hour to km/h on save', () => {
    expect(parseFieldInput('best_speed_kmh', '54.2')).toBe('87.23');
    expect(Number(parseFieldInput('best_speed_kmh', '54.2'))).toBeCloseTo(87.2264, 2);
  });

  it('keeps plain numbers in their canonical units', () => {
    expect(parseFieldInput('motor_kv', '2050')).toBe('2050');
    expect(parseFieldInput('battery_mah', '6500')).toBe('6500');
    expect(parseFieldInput('trans_ratio', '2.85')).toBe('2.85');
    expect(parseFieldInput('tire_od_mm', '57.50')).toBe('57.5');
    expect(parseFieldInput('pinion', '17')).toBe('17');
    expect(parseFieldInput('spur', '40')).toBe('40');
  });
});

describe('validation', () => {
  it('rejects empty input for every field kind', () => {
    expect(parseFieldInput('motor', '')).toBeNull();
    expect(parseFieldInput('motor_kv', '   ')).toBeNull();
    expect(parseFieldInput('pinion', '')).toBeNull();
    expect(parseFieldInput('cells', '')).toBeNull();
    expect(parseFieldInput('pitch', ' ')).toBeNull();
    expect(parseFieldInput('best_speed_kmh', '')).toBeNull();
    expect(parseFieldInput('best_speed_date', '')).toBeNull();
  });

  it('rejects zero, negatives, letters and comma decimals', () => {
    for (const input of ['0', '0.0', '-5', '-0.5', 'abc', '5a', '3,5', '1e3', '+5']) {
      expect(parseFieldInput('weight_g', input)).toBeNull();
      expect(parseFieldInput('motor_kv', input)).toBeNull();
      expect(parseFieldInput('best_speed_kmh', input)).toBeNull();
    }
  });

  it('rejects fractions for integer fields', () => {
    expect(parseFieldInput('pinion', '17.5')).toBeNull();
    expect(parseFieldInput('spur', '40.0')).toBeNull();
    expect(parseFieldInput('pinion', '17')).toBe('17');
  });

  it('trims text fields', () => {
    expect(parseFieldInput('motor', '  Hobbywing  ')).toBe('Hobbywing');
    expect(parseFieldInput('receiver', 'SR315')).toBe('SR315');
  });

  it('validates pitch options and custom values', () => {
    for (const option of PITCH_OPTIONS) {
      expect(parsePitch(option, '')).toBe(option);
    }
    expect(parsePitch(CUSTOM_PITCH, 'Mod 1.25')).toBe('Mod 1.25');
    expect(parsePitch(CUSTOM_PITCH, '   ')).toBeNull();
    expect(parsePitch('Not a pitch', '')).toBeNull();
  });

  it('keeps the cell count between 1 and 12', () => {
    expect(parseCellsValue(1)).toBe('1');
    expect(parseCellsValue(12)).toBe('12');
    expect(parseCellsValue(0)).toBeNull();
    expect(parseCellsValue(13)).toBeNull();
    expect(parseCellsValue(1.5)).toBeNull();
    expect(parseFieldInput('cells', '6')).toBe('6');
    expect(parseFieldInput('cells', '0')).toBeNull();
    expect(parseFieldInput('cells', '13')).toBeNull();
    expect(parseFieldInput('cells', '6.5')).toBeNull();
    expect(initialCells(null)).toBe(3);
    expect(initialCells('6')).toBe(6);
    expect(initialCells('13')).toBe(3);
    expect(storedCells('12')).toBe(12);
    expect(storedCells('0')).toBeNull();
    expect(formatCellCount(6)).toEqual({ label: '6S', voltage: '22.2 V' });
  });
});

describe('inline row steppers', () => {
  it('describes the current value and bounds for steppable fields', () => {
    expect(stepFieldInfo('cells', '6')).toEqual({ value: 6, min: 1, max: 12 });
    expect(stepFieldInfo('pinion', '17')).toEqual({ value: 17, min: 1, max: 200 });
    expect(stepFieldInfo('spur', '40')).toEqual({ value: 40, min: 1, max: 200 });
  });

  it('has no stepper info for empty, invalid or other fields', () => {
    expect(stepFieldInfo('cells', null)).toBeNull();
    expect(stepFieldInfo('cells', '   ')).toBeNull();
    expect(stepFieldInfo('cells', '0')).toBeNull();
    expect(stepFieldInfo('pinion', '')).toBeNull();
    expect(stepFieldInfo('spur', '40.5')).toBeNull();
    expect(stepFieldInfo('battery_mah', '6500')).toBeNull();
    expect(stepFieldInfo('motor', '1515')).toBeNull();
  });

  it('steps cells by one within 1 to 12', () => {
    expect(stepFieldValue('cells', '6', 1)).toBe('7');
    expect(stepFieldValue('cells', '6', -1)).toBe('5');
    expect(stepFieldValue('cells', '1', -1)).toBeNull();
    expect(stepFieldValue('cells', '12', 1)).toBeNull();
    expect(stepFieldValue('cells', '6', 0)).toBe('6');
  });

  it('steps pinion and spur by one within 1 to 200', () => {
    expect(stepFieldValue('pinion', '17', 1)).toBe('18');
    expect(stepFieldValue('pinion', '17', -1)).toBe('16');
    expect(stepFieldValue('pinion', '1', -1)).toBeNull();
    expect(stepFieldValue('spur', '40', 1)).toBe('41');
    expect(stepFieldValue('spur', '200', 1)).toBeNull();
    expect(stepFieldValue('spur', '200', -1)).toBe('199');
  });

  it('rejects invalid stored values, non-steppable fields and fractional steps', () => {
    expect(stepFieldValue('cells', '', 1)).toBeNull();
    expect(stepFieldValue('pinion', 'abc', 1)).toBeNull();
    expect(stepFieldValue('pinion', '17', 0.5)).toBeNull();
    expect(stepFieldValue('battery_mah', '6500', 1)).toBeNull();
  });
});

describe('dates', () => {
  it('stores dates as YYYY-MM-DD in the local calendar', () => {
    expect(formatDateValue(new Date(2026, 4, 1))).toBe('2026-05-01');
    expect(todayDateString(new Date(2026, 11, 14))).toBe('2026-12-14');
  });

  it('parses valid dates and rejects impossible ones', () => {
    expect(parseDateInput('2026-05-01')).toBe('2026-05-01');
    expect(parseDateInput(' 2026-05-01 ')).toBe('2026-05-01');
    expect(parseDateInput('2026-02-30')).toBeNull();
    expect(parseDateInput('2026-13-01')).toBeNull();
    expect(parseDateInput('1 May 2026')).toBeNull();
  });

  it('prefills the stored date or defaults to today', () => {
    expect(initialDateString('2026-05-01', new Date(2026, 11, 14))).toBe('2026-05-01');
    expect(initialDateString(null, new Date(2026, 11, 14))).toBe('2026-12-14');
    const date = initialDateObject('2026-05-01');
    expect(formatDateValue(date)).toBe('2026-05-01');
    const today = initialDateObject(undefined, new Date(2026, 11, 14));
    expect(formatDateValue(today)).toBe('2026-12-14');
  });
});

describe('evaluation and change detection', () => {
  it('enables Save only when the input is valid and changed', () => {
    expect(evaluateFieldInput('weight_g', '2268', '5.0')).toEqual({
      valid: true,
      changed: false,
      value: '2268',
    });
    expect(evaluateFieldInput('weight_g', '2268', '5.00')).toEqual({
      valid: true,
      changed: false,
      value: '2268',
    });
    expect(evaluateFieldInput('weight_g', '2268', '5.1')).toEqual({
      valid: true,
      changed: true,
      value: '2313',
    });
    expect(evaluateFieldInput('weight_g', null, '')).toEqual({
      valid: false,
      changed: false,
      value: null,
    });
    expect(evaluateFieldInput('weight_g', null, '5.0')).toEqual({
      valid: true,
      changed: true,
      value: '2268',
    });
    expect(evaluateFieldInput('motor', '1515', '1515 ').changed).toBe(false);
    expect(evaluateFieldInput('motor', '1515', '1515 Sensored').changed).toBe(true);
  });

  it('validates a renamed car', () => {
    expect(evaluateRename('Talion', 'Talion')).toEqual({
      valid: true,
      changed: false,
      value: 'Talion',
    });
    expect(evaluateRename('Talion', '   ')).toEqual({
      valid: false,
      changed: false,
      value: null,
    });
    expect(evaluateRename('Talion', '  Kraton  ')).toEqual({
      valid: true,
      changed: true,
      value: 'Kraton',
    });
  });

  it('evaluates cells against the stored count', () => {
    expect(evaluateCells('6', 6)).toEqual({ valid: true, changed: false, value: '6' });
    expect(evaluateCells('6', 7)).toEqual({ valid: true, changed: true, value: '7' });
    expect(evaluateCells(null, 3)).toEqual({ valid: true, changed: true, value: '3' });
    expect(evaluateCells(null, 13).valid).toBe(false);
  });

  it('evaluates pitch options and custom values', () => {
    expect(evaluatePitch('32P', '32P', '')).toEqual({
      valid: true,
      changed: false,
      value: '32P',
    });
    expect(evaluatePitch('32P', '48P', '').changed).toBe(true);
    expect(evaluatePitch(null, CUSTOM_PITCH, 'Mod 1.25')).toEqual({
      valid: true,
      changed: true,
      value: 'Mod 1.25',
    });
    expect(evaluatePitch('Mod 1', CUSTOM_PITCH, '   ').valid).toBe(false);
    expect(evaluatePitch('Mod 1.25', CUSTOM_PITCH, 'Mod 1.25').changed).toBe(false);
  });

  it('saves the best speed and date together', () => {
    expect(evaluateBestSpeed(null, null, '', '2026-12-14').valid).toBe(false);
    expect(evaluateBestSpeed(null, null, '54.2', 'not a date').valid).toBe(false);
    expect(evaluateBestSpeed(null, null, '54.2', '2026-12-14')).toEqual({
      valid: true,
      changed: true,
      speed: '87.23',
      date: '2026-12-14',
    });
  });

  it('keeps the stored speed when only the date changes', () => {
    expect(evaluateBestSpeed('87.2', '2026-05-01', '54.2', '2026-05-01')).toEqual({
      valid: true,
      changed: false,
      speed: '87.2',
      date: '2026-05-01',
    });
    expect(evaluateBestSpeed('87.2', '2026-05-01', '54.2', '2026-05-02')).toEqual({
      valid: true,
      changed: true,
      speed: '87.2',
      date: '2026-05-02',
    });
    expect(evaluateBestSpeed('87.2', '2026-05-01', '60', '2026-05-01').speed).toBe('96.56');
  });

  it('treats a missing date on an existing speed as a change to save today', () => {
    expect(evaluateBestSpeed('87.2', null, '54.2', '2026-12-14')).toEqual({
      valid: true,
      changed: true,
      speed: '87.2',
      date: '2026-12-14',
    });
  });
});
